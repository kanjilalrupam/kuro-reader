#!/usr/bin/env bash
set -euo pipefail

# 1. Add 2 GB swapfile for 1 GB e2-micro RAM stability
if [ ! -f /swapfile ]; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi

# 2. Install Docker if missing
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
  sudo usermod -aG docker "$USER" || true
fi

# 3. Clone repo and start Suwayomi-Server
if [ ! -d "$HOME/kuro-reader" ]; then
  git clone https://github.com/kanjilalrupam/kuro-reader.git "$HOME/kuro-reader"
fi

cd "$HOME/kuro-reader/deploy/suwayomi"
sudo docker compose up -d

echo "Suwayomi-Server is starting on port 4567!"