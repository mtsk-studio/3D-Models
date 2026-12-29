#!/usr/bin/env bash
# Runs only on a cache miss in the Linux Actions runner. Nothing here goes into Pages.
set -euo pipefail
cd "$1"
fetch() {
  curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
    --retry 2 --connect-timeout 15 --max-time 150 -o "$1" "$2"
  echo "$3  $1" | sha256sum --check
}

fetch llama.tar.gz \
  https://github.com/ggml-org/llama.cpp/releases/download/b13801/llama-b13801-bin-ubuntu-x64.tar.gz \
  55a4deab44cd11f9543c1f081e48155137dcc11d4a887116a86aa85b0e85b48f
tar -xzf llama.tar.gz --strip-components=1

base=https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF/resolve/52d6c8ffea26cc873ac5ad116f8631268d7eb503
fetch vision.gguf "$base/mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf" \
  f9a68fabba69c3b81e153367b2c7521030b0fa8bb0de400c9599c8e6725f9c82
fetch text.gguf "$base/Qwen3VL-2B-Instruct-Q4_K_M.gguf" \
  089d75c52f4b7ffc56ba998ffc50aae89fcafc755f9e7208aacca281dca6c2ae
