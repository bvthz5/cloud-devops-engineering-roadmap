# 11 - MCQ: Amazon Route 53, CloudFront & ACM

> **Instructions:** Test your production architecture skills on DNS routing, Health Checks, CloudFront OAC/Signed Cookies/Edge Compute, and ACM certificates. Review explanations at the bottom.

---

### Questions

**1. You need to map your naked Zone Apex domain (`example.com`) to an Application Load Balancer while incurring zero Route 53 DNS query charges. Which record type must you use?**
- A) Standard `CNAME` record
- B) **Route 53 `A` Alias record**
- C) `TXT` record
- D) `SRV` record

**2. A backend microservice runs inside a private VPC subnet with no public IP. How can you configure Route 53 DNS Failover to detect when this private service fails and switch traffic to a secondary DR region?**
- A) Configure a Route 53 HTTP Endpoint Health Check targeting the private IP `10.0.2.15`.
- B) Create a **CloudWatch Alarm** monitoring the private service's metrics, and create a **Route 53 CloudWatch Alarm Health Check** linked to that alarm.
- C) Attach an Internet Gateway directly to the private subnet.
- D) Use a `CNAME` record with `TTL = 0`.

**3. You created an AWS Certificate Manager (ACM) public certificate in `eu-central-1` for `shop.example.com`, but it does NOT appear in the SSL Certificate dropdown when configuring Amazon CloudFront. Why?**
- A) CloudFront does not support ACM certificates.
- B) ACM certificates attached to **Amazon CloudFront MUST be created in `us-east-1` (N. Virginia)**.
- C) CloudFront only accepts Email-validated certificates.
- D) Wildcard certificates cannot be used with CloudFront.

**4. You migrated a private S3 bucket fronted by CloudFront from SSE-S3 encryption to **SSE-KMS (Customer Managed Key)** using Origin Access Control (OAC), and all users immediately start getting `403 AccessDenied`. What is missing?**
- A) You must make the S3 bucket public.
- B) The **KMS CMK Key Policy** must grant `cloudfront.amazonaws.com` `kms:Decrypt` (and `kms:GenerateDataKey*`) permission scoped to your Distribution ARN.
- C) OAC does not support SSE-KMS; you must switch back to legacy OAI.
- D) You must disable HTTPS on CloudFront.

**5. An online learning platform streams paid HLS videos (each lecture has 200 `.ts` media segments under `/courses/devops/*`) to logged-in browser subscribers without modifying the playlist URLs. What is the cleanest CloudFront access control mechanism?**
- A) S3 Bucket ACLs
- B) CloudFront Signed URLs generated per `.ts` segment
- C) **CloudFront Signed Cookies** backed by a **Trusted Key Group**
- D) CloudFront Field-Level Encryption

**6. You need to inject `Strict-Transport-Security` and `Content-Security-Policy` headers on 50 million daily CloudFront responses with `< 1 ms` latency, zero cold starts, and the lowest possible cost. Which edge compute option should you choose?**
- A) Lambda@Edge (Origin Response)
- B) **CloudFront Functions (Viewer Response)** (or a built-in CloudFront Response Headers Policy!)
- C) AWS Lambda Function URL
- D) EC2 Auto Scaling Group behind an NLB

**7. Which edge compute service is required if you must query an **Amazon DynamoDB** table and inspect an HTTP **`POST` request body** on an Origin Request in CloudFront?**
- A) CloudFront Functions
- B) **Lambda@Edge**
- C) Route 53 Resolver Rules
- D) Origin Access Control (OAC)

**8. A gaming company needs global low-latency routing over **UDP** with **2 static Anycast IP addresses** and **< 30-second regional failover unaffected by client DNS TTL caching**. Which AWS service should they deploy?**
- A) Amazon CloudFront
- B) **AWS Global Accelerator**
- C) Route 53 Weighted Routing Policy
- D) Amazon API Gateway Edge-Optimized

**9. How do you ensure EC2 workloads inside an AWS VPC can resolve on-premises corporate domains (`*.corp.local`) hosted on on-premises Active Directory DNS servers over Direct Connect?**
- A) Create a Route 53 Public Hosted Zone for `corp.local`.
- B) Create a **Route 53 Resolver Outbound Endpoint** with a Forwarding Rule targeting your on-premises DNS server IPs.
- C) Create a Route 53 Resolver Inbound Endpoint only.
- D) Enable CloudFront Origin Shield.

**10. An attacker discovers your ALB's public DNS name and sends 30,000 RPS directly to the ALB, bypassing your CloudFront + AWS WAF layer. What is the complete two-layer defense?**
- A) Delete the ALB's Route 53 record.
- B) Restrict the ALB Security Group inbound rule to the AWS-managed **`com.amazonaws.global.cloudfront.origin-facing` Prefix List** AND validate a secret **`X-Origin-Verify` custom header** on an ALB Listener Rule.
- C) Enable S3 Block Public Access on the ALB.
- D) Set Route 53 TTL to 86,400 seconds.

**11. Why does a React Single Page Application (SPA) hosted on S3 + CloudFront load `/` fine, yet return `403`/`404` when a user hits browser Refresh on `/settings/profile`?**
- A) CloudFront strips all URL paths longer than 10 characters.
- B) S3 looks for a literal object named `settings/profile` which doesn't exist — configure CloudFront Custom Error Responses (`403`/`404` → `/index.html` HTTP `200`) or a Viewer Request CloudFront Function URL rewrite.
- C) ACM certificates block nested URL paths.
- D) S3 does not support HTTPS.

**12. An ACM DNS-validated certificate was requested for `*.example.com`. Which hostname is **NOT** covered by this certificate?**
- A) `www.example.com`
- B) `api.example.com`
- C) **`example.com`** (naked apex) and **`dev.api.example.com`** (multi-level subdomain)
- D) `shop.example.com`

---

### ✅ Answer Key & Explanations

1. **B** — Only **Route 53 Alias records** work at the Zone Apex (`example.com`) and queries to AWS resources via Alias are **free**.
2. **B** — Public Route 53 health checkers cannot reach private IPs; a **CloudWatch Alarm Health Check** monitors private VPC metrics and triggers failover automatically.
3. **B** — CloudFront is a global service whose control plane requires ACM certificates to be provisioned strictly in **`us-east-1`**.
4. **B** — OAC supports SSE-KMS (unlike legacy OAI), **provided** the KMS CMK Key Policy explicitly grants `cloudfront.amazonaws.com` `kms:Decrypt`.
5. **C** — **CloudFront Signed Cookies** authorize wildcard paths (`/courses/devops/*`) across hundreds of HLS segments without changing URLs.
6. **B** — **CloudFront Functions** execute at 600+ Edge POPs in `< 1 ms` with zero cold starts at 1/6th the cost of Lambda@Edge (and static headers can even use a free Managed Response Headers Policy!).
7. **B** — CloudFront Functions have no network/SDK/body access and cannot run on Origin Request; **Lambda@Edge** supports full AWS SDK calls and POST body inspection.
8. **B** — **AWS Global Accelerator** provides 2 static Anycast IPs for TCP/UDP with instant health-checked failover and zero DNS TTL caching delay.
9. **B** — **Outbound Resolver Endpoints + Forwarding Rules** send DNS queries *out* from AWS VPCs to on-premises DNS servers (Inbound Endpoints do the reverse!).
10. **B** — Combining the **CloudFront Managed Prefix List** (network lock) + rotated **`X-Origin-Verify` secret header** (tenant isolation) guarantees zero WAF bypass.
11. **B** — Client-side SPA routing requires rewriting missing routes back to `/index.html` via a CloudFront Function or Custom Error Responses.
12. **C** — A wildcard `*.example.com` covers only one subdomain level; always include both `example.com` and `*.example.com` as SANs!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
