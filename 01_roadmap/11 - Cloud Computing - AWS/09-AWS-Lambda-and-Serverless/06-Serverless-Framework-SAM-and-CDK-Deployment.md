# 06 - Serverless IaC & Deployment: AWS SAM, AWS CDK, Serverless Framework & Terraform

> **Focus:** Production Infrastructure-as-Code (IaC) frameworks for building, testing locally, and deploying serverless applications safely — **AWS SAM (`template.yaml`)**, **AWS CDK (TypeScript/Python)**, **Serverless Framework (`serverless.yml`)**, and **Terraform**, plus automated Canary/Linear Lambda rollouts via CodeDeploy.

---

## ⚖️ 1. Choosing the Right Serverless IaC Framework

| Framework | Authoring Format | Underlying Engine | Standout Superpower | Best Fit |
| :--- | :--- | :--- | :--- | :--- |
| **AWS SAM** | Declarative YAML (`template.yaml`) | CloudFormation Transform (`AWS::Serverless-2016-10-31`) | Native `sam local start-api` Docker emulation, `sam sync --watch` hot reload, 2-line CodeDeploy Canary deploys! | AWS-first teams wanting clean YAML + fast local Lambda/API testing. |
| **AWS CDK** | Imperative Code (**TypeScript, Python, Java, Go, C#**) | CloudFormation (`cdk synth`) | Auto-bundles TypeScript/Python (`NodejsFunction`), L2 constructs with secure defaults, unit-testable infra (`jest`/`pytest`), reusable internal company libraries! | **Enterprise software engineering teams** scaling complex AWS serverless platforms. |
| **Serverless Framework** | Declarative YAML (`serverless.yml`) | CloudFormation (AWS) / Multi-cloud | Huge community plugin ecosystem, rapid startup developer ergonomics (note: v4 licensing model for larger orgs). | Rapid developer prototyping & existing Serverless Framework shops. |
| **Terraform / OpenTofu** | Declarative HCL (`.tf`) | Direct AWS APIs (State file) | Unified multi-cloud & platform state (VPC + EKS + RDS + Lambda + Datadog + Cloudflare in one graph). | Platform/DevOps teams standardizing ALL cloud infra on Terraform. |

---

## 🐿️ 2. AWS SAM (Serverless Application Model) Deep Dive

AWS SAM extends CloudFormation with high-level shorthand resources (`AWS::Serverless::Function`, `AWS::Serverless::HttpApi`, `AWS::Serverless::SimpleTable`, `AWS::Serverless::StateMachine`) that automatically expand into full IAM roles, API routes, and CodeDeploy deployment groups during deployment!

### 2.1 Production `template.yaml` (Canary Rollout + Auto-Rollback + Least-Privilege Policy Templates)
```yaml
AWSTemplateFormatVersion: '2010-09-09'
Transform: AWS::Serverless-2016-10-31
Description: Production Serverless Orders API with SAM Canary Deployment

Globals:
  Function:
    Runtime: python3.12
    Architectures: [arm64]
    Timeout: 10
    MemorySize: 512
    Tracing: Active
    Environment:
      Variables:
        ORDERS_TABLE: !Ref OrdersTable

Resources:
  OrdersHttpApi:
    Type: AWS::Serverless::HttpApi
    Properties:
      StageName: prod

  CreateOrderFunction:
    Type: AWS::Serverless::Function
    Properties:
      CodeUri: src/orders/
      Handler: app.handler
      AutoPublishAlias: live
      DeploymentPreference:
        Type: Canary10Percent5Minutes # Shifts 10% traffic for 5m, auto-rolls back if alarm fires!
        Alarms:
          - !Ref CreateOrderErrorAlarm
      Policies:
        - DynamoDBCrudPolicy: # Built-in SAM least-privilege policy template!
            TableName: !Ref OrdersTable
      Events:
        CreateOrderRoute:
          Type: HttpApi
          Properties:
            ApiId: !Ref OrdersHttpApi
            Path: /orders
            Method: POST

  CreateOrderErrorAlarm:
    Type: AWS::CloudWatch::Alarm
    Properties:
      Namespace: AWS/Lambda
      MetricName: Errors
      Dimensions:
        - Name: FunctionName
          Value: !Ref CreateOrderFunction
      Statistic: Sum
      Period: 60
      EvaluationPeriods: 1
      Threshold: 1
      ComparisonOperator: GreaterThanOrEqualToThreshold
      TreatMissingData: notBreaching

  OrdersTable:
    Type: AWS::Serverless::SimpleTable
    Properties:
      PrimaryKey:
        Name: orderId
        Type: String

Outputs:
  ApiEndpoint:
    Value: !Sub "https://${OrdersHttpApi}.execute-api.${AWS::Region}.amazonaws.com/prod"
```

### 2.2 Essential SAM CLI Developer Lifecycle Commands
```bash
# 1. Scaffold a new project interactively
sam init --runtime python3.12 --name orders-service

# 2. Build dependencies inside a Lambda-matching Linux Docker container (handles C-extensions/ARM64!)
sam build --use-container

# 3. Test API Gateway + Lambda locally on http://127.0.0.1:3000 (Docker-backed)
sam local start-api
sam local invoke CreateOrderFunction --event events/order.json

# 4. Ultra-fast dev loop: live-sync code changes directly to AWS Dev Sandbox in 2 seconds!
sam sync --stack-name orders-dev --watch

# 5. Production guided deployment (saves settings to samconfig.toml for CI/CD)
sam deploy --guided
```

---

## 💻 3. AWS CDK (Cloud Development Kit) for Serverless (TypeScript)

AWS CDK eliminates hundreds of lines of verbose YAML by providing **L2 Constructs** with built-in esbuild bundling and semantic `.grantReadWriteData()` least-privilege IAM helpers:

```typescript
import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Construct } from 'constructs';

export class OrdersServerlessStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const ordersTable = new dynamodb.Table(this, 'OrdersTable', {
      partitionKey: { name: 'orderId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecovery: true,
    });

    // Automatically compiles & tree-shakes TypeScript via esbuild!
    const ordersFn = new NodejsFunction(this, 'OrdersHandler', {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      entry: 'src/orders.ts',
      memorySize: 512,
      tracing: lambda.Tracing.ACTIVE,
      environment: { TABLE_NAME: ordersTable.tableName },
    });

    // Generates exact least-privilege IAM policy scoped strictly to this table!
    ordersTable.grantReadWriteData(ordersFn);

    const httpApi = new apigwv2.HttpApi(this, 'OrdersApi');
    httpApi.addRoutes({
      path: '/orders',
      methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.POST],
      integration: new HttpLambdaIntegration('OrdersIntegration', ordersFn),
    });

    new cdk.CfnOutput(this, 'ApiUrl', { value: httpApi.apiEndpoint });
  }
}
```

```bash
# CDK Lifecycle Commands
cdk bootstrap aws://123456789012/us-east-1   # Once per account/region
cdk diff                                     # Preview exact IAM & resource changes!
cdk deploy --require-approval broadening     # Deploy safely in CI/CD
```

---

## ⚡ 4. Serverless Framework (`serverless.yml`) Snapshot
```yaml
service: orders-api
frameworkVersion: '4'

provider:
  name: aws
  runtime: nodejs22.x
  architecture: arm64
  region: us-east-1
  iam:
    role:
      statements:
        - Effect: Allow
          Action: [dynamodb:PutItem, dynamodb:GetItem]
          Resource: !GetAtt OrdersTable.Arn

functions:
  createOrder:
    handler: src/handler.create
    events:
      - httpApi:
          path: /orders
          method: post
```
```bash
npx serverless deploy --stage prod
npx serverless logs -f createOrder --tail
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - AWS Step Functions State Machines and Orchestration](./05-AWS-Step-Functions-State-Machines-and-Orchestration.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
