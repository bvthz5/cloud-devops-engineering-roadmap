# 10 - Hands-On Practice: Secure Global Static Website (Private S3 + CloudFront OAC + Edge Function)

> **Project Goal:** Deploy a zero-trust, globally accelerated HTTPS static website using a **100% Private S3 Bucket (Block Public Access ON)**, **Amazon CloudFront with Origin Access Control (OAC)**, a **CloudFront Function** injecting `HSTS`/`CSP`/`X-Frame-Options` security headers at 600+ Edge POPs, and verify cache hits (`X-Cache: Hit from cloudfront`), direct-S3 blocking (`403`), and cache invalidation live via CLI!

---

## 🏗️ Demo Project Architecture

```text
[ User Browser / curl ] ──► HTTPS (TLS 1.2+) ──► [ Amazon CloudFront Distribution ]
                                                    ├── Viewer Response: CloudFront Function (Security Headers)
                                                    ├── CachingOptimized Managed Policy
                                                    └── Origin Access Control (OAC SigV4)
                                                               │
                                                               ▼ (AWS:SourceArn Restricted Policy)
                                                 [ Private Amazon S3 Bucket ]
                                                 • Block ALL Public Access: ENABLED
                                                 • Direct public S3 URL ──► 403 AccessDenied!
```

**Estimated Cost:** **\$0.00** (100% covered inside AWS Always-Free Tier — CloudFront includes 1 TB egress + 10M HTTP/S requests + 2M CloudFront Function invocations/month free!).

---

## 🛠️ Phase 1: Create 100% Private S3 Bucket & Upload Site Assets

```bash
export AWS_REGION="us-east-1"
export ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
export BUCKET_NAME="lab-cf-oac-site-${ACCOUNT_ID}-${RANDOM}"

# 1. Create S3 Bucket & Enforce Block ALL Public Access
aws s3api create-bucket --bucket "$BUCKET_NAME" --region "$AWS_REGION"

aws s3api put-public-access-block \
  --bucket "$BUCKET_NAME" \
  --public-access-block-configuration \
    BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

# 2. Create Website HTML & Upload with Cache-Control Headers
cat <<'EOF' > index.html
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>AWS CloudFront OAC Production Lab</title></head>
<body style="font-family:sans-serif;max-width:680px;margin:4rem auto;">
  <h1>Secure Global Delivery via CloudFront OAC!</h1>
  <p>Served from a 100% private Amazon S3 bucket protected by SigV4 Origin Access Control + CloudFront Security Headers Function.</p>
  <p><strong>Version:</strong> v1.0</p>
</body>
</html>
EOF

aws s3 cp index.html "s3://${BUCKET_NAME}/index.html" \
  --content-type "text/html" \
  --cache-control "public, max-age=300"

# 3. Verify direct public S3 access is BLOCKED (must return HTTP 403!)
curl -s -o /dev/null -w "Direct S3 HTTP Status (Expected 403): %{http_code}\n" \
  "https://${BUCKET_NAME}.s3.${AWS_REGION}.amazonaws.com/index.html"
```

---

## ⚡ Phase 2: Create Origin Access Control (OAC) & CloudFront Security Headers Function

```bash
# 1. Create CloudFront Origin Access Control (SigV4 for S3)
export OAC_ID=$(aws cloudfront create-origin-access-control \
  --origin-access-control-config "{
    \"Name\": \"lab-s3-oac-${RANDOM}\",
    \"Description\": \"SigV4 OAC for private S3 static site\",
    \"SigningProtocol\": \"sigv4\",
    \"SigningBehavior\": \"always\",
    \"OriginAccessControlOriginType\": \"s3\"
  }" \
  --query 'OriginAccessControl.Id' --output text)

# 2. Create & Publish Viewer-Response CloudFront Function for Security Headers
cat <<'EOF' > security-headers.js
function handler(event) {
    var headers = event.response.headers;
    headers['strict-transport-security'] = { value: 'max-age=63072000; includeSubdomains; preload' };
    headers['x-content-type-options']    = { value: 'nosniff' };
    headers['x-frame-options']           = { value: 'DENY' };
    headers['x-served-by-lab']           = { value: 'cloudfront-function-edge' };
    return event.response;
}
EOF

FUNC_ETAG=$(aws cloudfront create-function \
  --name "lab-security-headers-${ACCOUNT_ID}" \
  --function-config '{"Comment":"Inject HSTS & Security Headers","Runtime":"cloudfront-js-2.0"}' \
  --function-code fileb://security-headers.js \
  --query 'ETag' --output text)

export FUNC_ARN=$(aws cloudfront publish-function \
  --name "lab-security-headers-${ACCOUNT_ID}" \
  --if-match "$FUNC_ETAG" \
  --query 'FunctionSummary.FunctionMetadata.FunctionARN' --output text)
```

---

## 🌍 Phase 3: Create CloudFront Distribution & Apply Least-Privilege S3 OAC Policy

```bash
# Managed Cache Policy ID for CachingOptimized = 658327ea-f89d-4fab-a63d-7e88639e58f6
cat <<EOF > dist-config.json
{
  "CallerReference": "lab-cf-$(date +%s)",
  "Comment": "Lab Private S3 + OAC + CF Function",
  "Enabled": true,
  "DefaultRootObject": "index.html",
  "Origins": {
    "Quantity": 1,
    "Items": [{
      "Id": "S3PrivateOrigin",
      "DomainName": "${BUCKET_NAME}.s3.${AWS_REGION}.amazonaws.com",
      "OriginAccessControlId": "${OAC_ID}",
      "S3OriginConfig": { "OriginAccessIdentity": "" }
    }]
  },
  "DefaultCacheBehavior": {
    "TargetOriginId": "S3PrivateOrigin",
    "ViewerProtocolPolicy": "redirect-to-https",
    "AllowedMethods": { "Quantity": 2, "Items": ["GET", "HEAD"] },
    "Compress": true,
    "CachePolicyId": "658327ea-f89d-4fab-a63d-7e88639e58f6",
    "FunctionAssociations": {
      "Quantity": 1,
      "Items": [{ "FunctionARN": "${FUNC_ARN}", "EventType": "viewer-response" }]
    }
  }
}
EOF

read -r DIST_ID DIST_DOMAIN <<< $(aws cloudfront create-distribution \
  --distribution-config file://dist-config.json \
  --query '[Distribution.Id, Distribution.DomainName]' --output text)

echo "Distribution Created: ${DIST_ID} -> https://${DIST_DOMAIN}"

# Authorize ONLY this exact CloudFront Distribution ARN in the Private S3 Bucket Policy!
cat <<EOF > s3-oac-policy.json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "AllowCloudFrontOACReadOnly",
    "Effect": "Allow",
    "Principal": { "Service": "cloudfront.amazonaws.com" },
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::${BUCKET_NAME}/*",
    "Condition": {
      "StringEquals": {
        "AWS:SourceArn": "arn:aws:cloudfront::${ACCOUNT_ID}:distribution/${DIST_ID}"
      }
    }
  }]
}
EOF

aws s3api put-bucket-policy --bucket "$BUCKET_NAME" --policy file://s3-oac-policy.json
echo "Waiting for global Edge propagation (~2-3 minutes)..."
aws cloudfront wait distribution-deployed --id "$DIST_ID"
```

---

## ✅ Phase 4: Verify Edge Cache Hit, Security Headers & Live Invalidation!

```bash
# 1. First Request: Observe X-Cache: Miss from cloudfront + our injected security headers!
curl -sI "https://${DIST_DOMAIN}/" | grep -iE "HTTP/|x-cache|strict-transport|x-frame|x-served-by"

# 2. Second Request: Observe X-Cache: Hit from cloudfront (Served straight from nearest Edge POP!)
curl -sI "https://${DIST_DOMAIN}/" | grep -iE "HTTP/|x-cache|age:"

# 3. Deploy v2.0 to S3 & Trigger Instant Edge Cache Invalidation!
sed -i 's/v1.0/v2.0 (Invalidated!)/' index.html
aws s3 cp index.html "s3://${BUCKET_NAME}/index.html" --content-type "text/html"
aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/index.html"

sleep 15
curl -s "https://${DIST_DOMAIN}/" | grep "Version"
```

---

## 🧹 Phase 5: Complete Cleanup
```bash
# Disable distribution first (CloudFront requires disabled state before deletion)
aws cloudfront get-distribution-config --id "$DIST_ID" > current-dist.json
ETAG=$(python3 -c "import json; print(json.load(open('current-dist.json'))['ETag'])")
python3 -c "import json; d=json.load(open('current-dist.json'))['DistributionConfig']; d['Enabled']=False; json.dump(d, open('disable-dist.json','w'))"
aws cloudfront update-distribution --id "$DIST_ID" --if-match "$ETAG" --distribution-config file://disable-dist.json >/dev/null
aws cloudfront wait distribution-deployed --id "$DIST_ID"

NEW_ETAG=$(aws cloudfront get-distribution --id "$DIST_ID" --query ETag --output text)
aws cloudfront delete-distribution --id "$DIST_ID" --if-match "$NEW_ETAG"
OAC_ETAG=$(aws cloudfront get-origin-access-control --id "$OAC_ID" --query ETag --output text)
aws cloudfront delete-origin-access-control --id "$OAC_ID" --if-match "$OAC_ETAG"
FN_ETAG=$(aws cloudfront describe-function --name "lab-security-headers-${ACCOUNT_ID}" --query ETag --output text)
aws cloudfront delete-function --name "lab-security-headers-${ACCOUNT_ID}" --if-match "$FN_ETAG"
aws s3 rb "s3://${BUCKET_NAME}" --force
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
