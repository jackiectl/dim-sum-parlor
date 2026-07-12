#!/bin/bash
# Bake the parlor's lighting on a GPU node.
#
#   sbatch tools/bake.sbatch                 # 2048px / 128 spp
#   sbatch tools/bake.sbatch 4096 256        # bigger, slower
#
# This is the one job in the project that actually wants a GPU. Cycles reaches it
# through CUDA/OptiX and needs no X server, so a headless compute node is fine.
# (Screenshotting the WebGL scene is the opposite case — it needs a display and a
# GPU does not help. See tools/shoot.js.)
#
# On a login-node CPU, 114 objects at 1024px / 16 spp took 40 minutes: too slow to
# iterate on, and rude to the shared node.

#SBATCH --job-name=parlor-bake
# Neda's account by default (user's call, 2026-07-12): it reaches BOTH A40
# (spgpu) and L40S (spgpu2) — engin1 turned out to be the restricted one, it
# cannot submit to spgpu2 at all. L40S first: newer card, shorter queue.
#SBATCH --account=nmasoud_owned1
#SBATCH --partition=spgpu2
#SBATCH --gres=gpu:1
#SBATCH --cpus-per-task=8
#SBATCH --mem=32G
#SBATCH --time=02:00:00
#SBATCH --output=tools/bake-%j.log

set -euo pipefail

SIZE=${1:-2048}
SAMPLES=${2:-128}

module load blender/4.0.2

nvidia-smi --query-gpu=name,memory.total --format=csv,noheader || true

cd "$SLURM_SUBMIT_DIR"
srun blender --background --python tools/blender/parlor.py -- \
    --bake --export --bake-size "$SIZE" --bake-samples "$SAMPLES"

echo "bake done: ${SIZE}px / ${SAMPLES} spp"
ls -la static/models/Parlor/
