import concurrent.futures
import json
import math
import os
import re
import secrets
import shutil
import subprocess
import time
import zipfile
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

import boto3
from botocore.config import Config

ISO_LANGUAGES = {
    "eng": ("English", "en"), "en": ("English", "en"),
    "spa": ("Spanish", "es"), "es": ("Spanish", "es"),
    "hin": ("Hindi", "hi"), "hi": ("Hindi", "hi"),
    "fra": ("French", "fr"), "fre": ("French", "fr"), "fr": ("French", "fr"),
    "deu": ("German", "de"), "ger": ("German", "de"), "de": ("German", "de"),
    "jpn": ("Japanese", "ja"), "ja": ("Japanese", "ja"),
    "kor": ("Korean", "ko"), "ko": ("Korean", "ko"),
    "zho": ("Chinese", "zh"), "chi": ("Chinese", "zh"), "zh": ("Chinese", "zh"),
    "ita": ("Italian", "it"), "it": ("Italian", "it"),
    "por": ("Portuguese", "pt"), "pt": ("Portuguese", "pt"),
    "rus": ("Russian", "ru"), "ru": ("Russian", "ru"),
    "ara": ("Arabic", "ar"), "ar": ("Arabic", "ar"),
    "ben": ("Bengali", "bn"), "bn": ("Bengali", "bn"),
    "tam": ("Tamil", "ta"), "ta": ("Tamil", "ta"),
    "tel": ("Telugu", "te"), "te": ("Telugu", "te"),
    "mar": ("Marathi", "mr"), "mr": ("Marathi", "mr"),
    "pan": ("Punjabi", "pa"), "pa": ("Punjabi", "pa"),
    "tur": ("Turkish", "tr"), "tr": ("Turkish", "tr"),
    "vie": ("Vietnamese", "vi"), "vi": ("Vietnamese", "vi"),
}


def probe_media(input_path: str) -> Dict[str, Any]:
    """Inspects duration, video dimensions/codec, and audio streams via ffprobe."""
    cmd = [
        "ffprobe", "-v", "error",
        "-show_format", "-show_streams",
        "-of", "json", input_path,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True, timeout=30)
    data = json.loads(res.stdout)
    fmt = data.get("format", {})
    streams = data.get("streams", [])

    duration_sec = float(fmt.get("duration") or 0.0)
    video_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    if not video_stream:
        raise ValueError("No video stream found in input media.")

    width = int(video_stream.get("width") or 1280)
    height = int(video_stream.get("height") or 720)
    video_codec = video_stream.get("codec_name", "unknown")

    audio_tracks: List[Dict[str, Any]] = []
    seen_names = set()
    audio_idx = 0
    for s in streams:
        if s.get("codec_type") != "audio":
            continue
        tags = s.get("tags", {}) or {}
        raw_lang = (tags.get("language") or tags.get("lang") or "").lower().strip()
        raw_title = tags.get("title") or tags.get("handler_name") or ""
        lang_info = ISO_LANGUAGES.get(raw_lang)
        if lang_info:
            friendly_name, lang_code = lang_info
        elif raw_title:
            friendly_name = raw_title
            lang_code = raw_lang or "und"
        elif raw_lang:
            friendly_name = raw_lang.upper()
            lang_code = raw_lang
        else:
            friendly_name = f"Audio Track {audio_idx + 1}"
            lang_code = "und"

        if friendly_name in seen_names:
            friendly_name = f"{friendly_name} ({audio_idx + 1})"
        seen_names.add(friendly_name)

        audio_tracks.append({
            "id": audio_idx,
            "stream_index": s.get("index", audio_idx),
            "name": friendly_name,
            "language": lang_code,
            "codec": s.get("codec_name", "aac"),
            "channels": int(s.get("channels") or 2),
        })
        audio_idx += 1

    return {
        "duration_sec": duration_sec,
        "width": width,
        "height": height,
        "video_codec": video_codec,
        "audio_tracks": audio_tracks,
    }


def get_video_encoder_args() -> List[str]:
    """Selects VOD-tuned NVENC if available, otherwise CPU libx264 veryfast."""
    try:
        test_cmd = [
            "ffmpeg", "-y", "-f", "lavfi", "-i", "nullsrc=s=256x256:d=0.1",
            "-c:v", "h264_nvenc", "-f", "null", "-",
        ]
        res = subprocess.run(test_cmd, capture_output=True, timeout=5)
        if res.returncode == 0:
            return [
                "-c:v", "h264_nvenc",
                "-preset", "p4",
                "-rc", "vbr",
                "-cq", "23",
                "-pix_fmt", "yuv420p",
                "-forced-idr", "1",
            ]
    except Exception:
        pass
    return ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p"]


def _normalize_m3u8_playlists(output_dir: Path) -> None:
    """Normalizes Windows backslashes to forward slashes in all generated .m3u8 files."""
    for m3u8_path in output_dir.rglob("*.m3u8"):
        content = m3u8_path.read_text(encoding="utf-8", errors="ignore")
        fixed_lines = []
        for line in content.splitlines():
            if line.startswith("#EXT-X-MEDIA") and 'URI="' in line:
                line = re.sub(r'URI="([^"]+)"', lambda m: f'URI="{m.group(1).replace(chr(92), "/")}"', line)
            elif not line.startswith("#") and line.strip():
                line = line.replace("\\", "/")
            fixed_lines.append(line)
        m3u8_path.write_text("\n".join(fixed_lines) + "\n", encoding="utf-8")


def _generate_vtt_sprites(input_path: str, output_dir: Path, duration_sec: float, interval_sec: int = 5) -> None:
    """Generates a 5-column storyboard sprite sheet and WebVTT file for hover previews."""
    if duration_sec <= 0:
        return
    cols = 5
    count = max(1, math.ceil(duration_sec / interval_sec))
    rows = max(1, math.ceil(count / cols))
    sprite_path = output_dir / "sprites.jpg"
    cmd = [
        "ffmpeg", "-y", "-i", input_path,
        "-vf", f"fps=1/{interval_sec},scale=160:90,tile={cols}x{rows}",
        "-frames:v", "1", "-q:v", "4",
        str(sprite_path),
    ]
    res = subprocess.run(cmd, capture_output=True, timeout=120)
    if res.returncode != 0 or not sprite_path.exists():
        return

    def fmt_ts(sec: float) -> str:
        h = int(sec // 3600)
        m = int((sec % 3600) // 60)
        s = sec % 60
        return f"{h:02d}:{m:02d}:{s:06.3f}"

    lines = ["WEBVTT", ""]
    for i in range(count):
        start = i * interval_sec
        end = min(duration_sec, (i + 1) * interval_sec)
        x = (i % cols) * 160
        y = (i // cols) * 90
        lines.append(f"{fmt_ts(start)} --> {fmt_ts(end)}")
        lines.append(f"sprites.jpg#xywh={x},{y},160,90")
        lines.append("")
    (output_dir / "sprites.vtt").write_text("\n".join(lines), encoding="utf-8")


def transcode_to_hls(
    input_path: str,
    output_dir: str,
    abr: bool = False,
    selected_audio_indices: Optional[List[int]] = None,
    encrypt_aes128: bool = False,
    generate_sprites: bool = False,
    threads: int = 4,
    progress_cb: Optional[Callable[[int], None]] = None,
) -> Dict[str, Any]:
    """
    Transcodes input media into 720p-capped HLS (single or 3-rung ABR) with optional
    multi-audio demuxing, AES-128 encryption, and VTT hover sprites.
    """
    out_path = Path(output_dir)
    out_path.mkdir(parents=True, exist_ok=True)
    meta = probe_media(input_path)
    duration_sec = max(1.0, meta["duration_sec"])
    available_audio = meta["audio_tracks"]

    chosen_audio = []
    if available_audio:
        if selected_audio_indices:
            chosen_audio = [a for a in available_audio if a["id"] in selected_audio_indices]
        if not chosen_audio:
            chosen_audio = [available_audio[0]]

    encoder_args = get_video_encoder_args()
    is_multi_audio = len(chosen_audio) > 1
    cap_height = min(720, meta["height"])
    # Ensure even height for yuv420p
    cap_height = cap_height - (cap_height % 2)

    key_info_path: Optional[Path] = None
    if encrypt_aes128:
        key_file = out_path / "enc.key"
        key_file.write_bytes(secrets.token_bytes(16))
        key_uri = "../enc.key" if (abr or is_multi_audio) else "enc.key"
        key_info_path = out_path / "enc.keyinfo"
        key_info_path.write_text(f"{key_uri}\n{key_file.as_posix()}\n", encoding="utf-8")

    common_hls = [
        "-force_key_frames", "expr:gte(t,n_forced*2)",
        "-hls_time", "4",
        "-hls_list_size", "0",
        "-hls_playlist_type", "vod",
        "-start_number", "0",
        "-hls_flags", "independent_segments",
        "-avoid_negative_ts", "make_zero",
        "-threads", str(threads),
    ]
    if key_info_path:
        common_hls += ["-hls_key_info_file", str(key_info_path)]

    args = ["ffmpeg", "-y", "-i", input_path]

    if abr and not is_multi_audio:
        # Single-decode 3-rung ABR (720p / 480p / 360p)
        args += [
            "-filter_complex",
            f"[0:v]split=3[v0][v1][v2];[v0]scale=-2:{cap_height}[v0out];[v1]scale=-2:480[v1out];[v2]scale=-2:360[v2out]",
        ]
        if chosen_audio:
            a_idx = chosen_audio[0]["id"]
            args += ["-map", "[v0out]", "-map", f"0:a:{a_idx}", "-map", "[v1out]", "-map", f"0:a:{a_idx}", "-map", "[v2out]", "-map", f"0:a:{a_idx}"]
            var_map = "v:0,a:0 v:1,a:1 v:2,a:2"
            audio_args = ["-c:a", "aac", "-b:a", "128k", "-ac", "2"]
        else:
            args += ["-map", "[v0out]", "-map", "[v1out]", "-map", "[v2out]"]
            var_map = "v:0 v:1 v:2"
            audio_args = []

        args += encoder_args + audio_args + common_hls + [
            "-master_pl_name", "master.m3u8",
            "-var_stream_map", var_map,
            "-hls_segment_filename", str(out_path / "v%v" / "seg_%03d.ts"),
            str(out_path / "v%v" / "playlist.m3u8"),
        ]
        master_name = "master.m3u8"
    elif is_multi_audio:
        # Demuxed multi-audio HLS (with optional 3-rung ABR)
        if abr:
            args += [
                "-filter_complex",
                f"[0:v]split=3[v0][v1][v2];[v0]scale=-2:{cap_height}[v0out];[v1]scale=-2:480[v1out];[v2]scale=-2:360[v2out]",
                "-map", "[v0out]", "-map", "[v1out]", "-map", "[v2out]",
            ]
            v_maps = [
                "v:0,agroup:audio,default:yes",
                "v:1,agroup:audio",
                "v:2,agroup:audio",
            ]
        else:
            args += ["-map", "0:v:0", "-vf", f"scale=-2:{cap_height}"]
            v_maps = ["v:0,agroup:audio,default:yes"]

        args += encoder_args
        a_maps = []
        for out_a_idx, track in enumerate(chosen_audio):
            args += [
                "-map", f"0:a:{track['id']}",
                f"-c:a:{out_a_idx}", "aac",
                f"-b:a:{out_a_idx}", "128k",
                f"-ac:a:{out_a_idx}", "2",
            ]
            clean_name = re.sub(r"[,:\s]+", "_", track["name"])
            def_str = "yes" if out_a_idx == 0 else "no"
            a_maps.append(f"a:{out_a_idx},agroup:audio,name:{clean_name},language:{track['language']},default:{def_str}")

        args += common_hls + [
            "-master_pl_name", "master.m3u8",
            "-var_stream_map", " ".join(v_maps + a_maps),
            "-hls_segment_filename", str(out_path / "v%v" / "seg_%03d.ts"),
            str(out_path / "v%v" / "playlist.m3u8"),
        ]
        master_name = "master.m3u8"
    else:
        # Single 720p HLS stream
        args += ["-map", "0:v:0", "-vf", f"scale=-2:{cap_height}"] + encoder_args
        if chosen_audio:
            args += ["-map", f"0:a:{chosen_audio[0]['id']}", "-c:a", "aac", "-b:a", "128k", "-ac", "2"]
        args += common_hls + [
            "-hls_segment_filename", str(out_path / "seg_%03d.ts"),
            str(out_path / "master.m3u8"),
        ]
        master_name = "master.m3u8"

    args += ["-progress", "pipe:1", "-nostats"]

    max_runtime = max(120.0, duration_sec * 2.5)
    start_time = time.monotonic()
    log_path = out_path / "ffmpeg.log"
    try:
        with log_path.open("w", encoding="utf-8", errors="ignore") as err_file:
            process = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=err_file, text=True)

            try:
                assert process.stdout is not None
                for line in process.stdout:
                    if time.monotonic() - start_time > max_runtime:
                        process.kill()
                        raise TimeoutError(f"FFmpeg exceeded max runtime ({max_runtime:.0f}s).")
                    if line.startswith("out_time_us="):
                        try:
                            us = int(line.split("=", 1)[1].strip())
                            pct = min(95, max(5, int((us / 1_000_000.0 / duration_sec) * 90) + 5))
                            if progress_cb:
                                progress_cb(pct)
                        except ValueError:
                            pass

                rc = process.wait(timeout=15)
                if rc != 0:
                    err = log_path.read_text(encoding="utf-8", errors="ignore") if log_path.exists() else "Unknown FFmpeg error"
                    raise RuntimeError(f"FFmpeg failed (code {rc}): {err[-1000:]}")
            finally:
                if process.poll() is None:
                    process.kill()
    finally:
        if key_info_path and key_info_path.exists():
            key_info_path.unlink(missing_ok=True)
        if log_path.exists():
            log_path.unlink(missing_ok=True)

    _normalize_m3u8_playlists(out_path)

    if generate_sprites:
        _generate_vtt_sprites(input_path, out_path, duration_sec)

    if progress_cb:
        progress_cb(100)

    total_bytes = sum(f.stat().st_size for f in out_path.rglob("*") if f.is_file())
    return {
        "master_playlist": master_name,
        "duration_sec": meta["duration_sec"],
        "output_bytes": total_bytes,
        "has_sprites": (out_path / "sprites.vtt").exists(),
        "encrypted": encrypt_aes128,
    }


def upload_directory_to_s3(
    local_dir: str,
    bucket: str,
    prefix: str,
    access_key_id: str,
    secret_access_key: str,
    endpoint_url: Optional[str] = None,
    region: str = "auto",
) -> str:
    """Uploads all generated HLS assets to a customer's S3/R2 bucket."""
    s3 = boto3.client(
        "s3",
        endpoint_url=endpoint_url or None,
        region_name=region or "auto",
        aws_access_key_id=access_key_id.strip(),
        aws_secret_access_key=secret_access_key.strip(),
        config=Config(signature_version="s3v4", retries={"max_attempts": 4, "mode": "standard"}),
    )

    clean_prefix = prefix.strip().strip("/")
    root_path = Path(local_dir)
    files = [p for p in root_path.rglob("*") if p.is_file()]

    def _upload_one(p: Path) -> None:
        rel = p.relative_to(root_path).as_posix()
        key = f"{clean_prefix}/{rel}" if clean_prefix else rel
        if p.suffix == ".m3u8":
            ct = "application/vnd.apple.mpegurl"
            cc = "no-cache, max-age=0"
        elif p.suffix == ".ts":
            ct = "video/MP2T"
            cc = "public, max-age=31536000, immutable"
        elif p.suffix == ".vtt":
            ct = "text/vtt"
            cc = "public, max-age=86400"
        elif p.suffix == ".jpg":
            ct = "image/jpeg"
            cc = "public, max-age=31536000, immutable"
        else:
            ct = "application/octet-stream"
            cc = "private, max-age=3600"
        s3.upload_file(str(p), bucket, key, ExtraArgs={"ContentType": ct, "CacheControl": cc})

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(_upload_one, f) for f in files]
        for fut in concurrent.futures.as_completed(futures):
            fut.result()

    master_key = f"{clean_prefix}/master.m3u8" if clean_prefix else "master.m3u8"
    if endpoint_url:
        return f"{endpoint_url.rstrip('/')}/{bucket}/{master_key}"
    if region and region != "auto":
        return f"https://{bucket}.s3.{region}.amazonaws.com/{master_key}"
    return f"https://{bucket}.s3.amazonaws.com/{master_key}"


def package_directory_to_zip(local_dir: str, zip_path: str) -> str:
    """Packages HLS output into a ZIP archive for 24h temporary download."""
    root_path = Path(local_dir)
    out_zip = Path(zip_path)
    out_zip.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_STORED) as zf:
        for p in root_path.rglob("*"):
            if p.is_file():
                zf.write(p, p.relative_to(root_path).as_posix())
    return str(out_zip)
