## Run it

The app is a Docker image for `linux/amd64` and `linux/arm64`:

```bash
docker run -d --name qichang -p 127.0.0.1:3000:3000 -v qichang-data:/app/.data --restart unless-stopped ghcr.io/vagharlix/qichang:{{VERSION}}
```

Then open http://localhost:3000. To update, pull the new tag and recreate the container: lists live in each visitor's browser, the volume only holds the cover image cache.

With Docker Compose, use the `compose.yaml` of the repository and set `image: ghcr.io/vagharlix/qichang:{{VERSION}}`.
