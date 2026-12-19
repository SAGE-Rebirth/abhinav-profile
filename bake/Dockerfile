# Path-traces the miniature data-centre sprites. Only needed when the art changes.
FROM debian:trixie-slim@sha256:353279db7fe205451ab3aaf24621c31ce51c344b72fc8a1e9e8003dc03833747
RUN apt-get update \
  && apt-get install -y --no-install-recommends blender python3-numpy python3-pil webp \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /work
