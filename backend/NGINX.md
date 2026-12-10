# Nginx and HTTPS deployment

The API listens on port 8000 inside Docker and on `127.0.0.1:8000` on the host. Nginx is the public entrypoint on ports 80 and 443. The included `default.conf` is a bootstrap config: it serves ACME challenges and permits HTTP API checks from localhost; other public HTTP requests return 404 until HTTPS is enabled.

## First certificate

1. Point `voneer-api.duckdns.org` at the EC2 public IPv4 address.
2. In the EC2 security group, allow inbound TCP 80 and 443. Remove the public inbound rule for 8000; keep SSH restricted to your own IP.
3. From `backend/`, start the API, worker, and bootstrap Nginx:

   ```sh
   docker compose up -d api worker nginx
   ```

4. Request the certificate. Replace the email with an address you control:

   ```sh
   docker compose --profile certificates run --rm certbot certonly \
     --webroot --webroot-path /var/www/certbot \
     --email you@example.com --agree-tos --no-eff-email \
     -d voneer-api.duckdns.org
   ```

5. Activate the HTTPS config and reload Nginx:

   ```sh
   mv nginx/conf.d/default.conf nginx/conf.d/bootstrap.conf.disabled
   cp nginx/conf.d/production.conf.template nginx/conf.d/default.conf
   docker compose exec nginx nginx -t
   docker compose exec nginx nginx -s reload
   ```

The API should then be reachable at `https://voneer-api.duckdns.org`; HTTP requests redirect to HTTPS. The API container is not exposed directly to the public network.

## Certificate renewal

Certbot certificates expire and must be renewed. Run this periodically on the server, then reload Nginx:

```sh
docker compose --profile certificates run --rm certbot renew --webroot --webroot-path /var/www/certbot
docker compose exec nginx nginx -s reload
```

Schedule that command with a systemd timer or cron before relying on the endpoint in production.
