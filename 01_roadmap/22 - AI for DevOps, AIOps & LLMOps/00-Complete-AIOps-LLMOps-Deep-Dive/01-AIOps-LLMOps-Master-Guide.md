# 01 — Complete AI for DevOps, AIOps & LLMOps Architecture Deep Dive

Modern Platform Engineers run **GPU-accelerated inference clusters**, automate incident triage with **AIOps**, and operate **LLMOps** observability, caching, and cost guardrails.

---

## 1. GPU Architecture & Kubernetes Scheduling (`NVIDIA GPU Operator`)
- **NVIDIA GPU Operator:** Automates deploying host GPU drivers, CUDA container toolkit, `nvidia-device-plugin`, **DCGM Exporter** (GPU memory/utilization/temperature metrics to Prometheus), and **MIG (Multi-Instance GPU)** slicing (splitting one A100/H100 80 GB GPU into isolated hardware slices).
- **VRAM Sizing Rule of Thumb:**
  - A **70B parameter model** in FP16 (2 bytes/param) needs **`~140 GB` VRAM** just for weights (plus KV-cache memory for active context windows) → requires 2× H100 80 GB or **INT4/AWQ quantization** (`~35–40 GB`).

---

## 2. Production LLM Inference Engines (`vLLM`, `TGI`, `Ollama`)
- **`vLLM` (PagedAttention + Continuous Batching):** Eliminates KV-cache memory fragmentation using OS-style virtual memory paging—increasing throughput by **10–24x** over naive HuggingFace inference!
- **`Ollama`:** Lightweight local/edge model runner (`11434`) ideal for air-gapped developer workstations and internal CI triage bots.
- **Semantic Caching (`Redis` vector similarity) & Prompt Guardrails:** Cache identical/near-identical LLM responses to cut token costs and latency, and enforce PII redaction + prompt-injection filters at the AI Gateway.

---

## 3. AIOps & LLMOps Observability
- **K8sGPT / AI Incident Triage:** Scans `CrashLoopBackOff`, `Pending` PVCs, and node events, correlating `kubectl describe` + logs into structured remediation summaries.
- **LLMOps Metrics (`Langfuse` / `OpenLLMetry`):** Track **TTFT** (Time to First Token), **TPOT** (Time Per Output Token), token burn per tenant, hallucination/eval scores, and GPU KV-cache saturation.
