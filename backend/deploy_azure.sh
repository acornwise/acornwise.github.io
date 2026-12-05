#!/bin/bash
# ==============================================================================
# Deploy AcornWise AI Coach Backend to Azure Container Apps
# Reuses existing OptiWealth / VCE English Azure Resource Group, ACR & CAE
# ==============================================================================
set -euo pipefail

RESOURCE_GROUP="${RESOURCE_GROUP:-rg-optiwealth-staging-australiaeast}"
ACR_NAME="${ACR_NAME:-optiwealthacr}"
CONTAINER_APP_NAME="${CONTAINER_APP_NAME:-acornwise-ai-backend}"
CAE_NAME="${CAE_NAME:-cae-optiwealth-staging}"
AZURE_OPENAI_ENDPOINT="${AZURE_OPENAI_ENDPOINT:-https://optiwealth-fairbid-resource.cognitiveservices.azure.com/}"
AZURE_OPENAI_DEPLOYMENT="${AZURE_OPENAI_DEPLOYMENT:-gpt-6.1-terra}"
AZURE_OPENAI_API_VERSION="${AZURE_OPENAI_API_VERSION:-2024-06-01}"
DAILY_BUDGET_USD="${DAILY_BUDGET_USD:-5.0}"

IMAGE_TAG="$(date +%Y%m%d%H%M%S)"
FULL_IMAGE="${ACR_NAME}.azurecr.io/${CONTAINER_APP_NAME}:${IMAGE_TAG}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "🚀 [1/3] Building & pushing container image via ACR..."
az acr build \
  --registry "$ACR_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --image "${CONTAINER_APP_NAME}:${IMAGE_TAG}" \
  --image "${CONTAINER_APP_NAME}:latest" \
  "$SCRIPT_DIR"

echo "🔄 [2/3] Deploying Azure Container App: ${CONTAINER_APP_NAME}..."
if az containerapp show --name "$CONTAINER_APP_NAME" --resource-group "$RESOURCE_GROUP" >/dev/null 2>&1; then
  az containerapp update \
    --name "$CONTAINER_APP_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --image "$FULL_IMAGE"
else
  if [ -z "${AZURE_OPENAI_KEY:-}" ]; then
    echo "❌ First-time create requires AZURE_OPENAI_KEY env var."
    echo "   Example: AZURE_OPENAI_KEY='...' ./deploy_azure.sh"
    exit 1
  fi

  ACR_PASSWORD=$(az acr credential show --name "$ACR_NAME" --query "passwords[0].value" -o tsv)

  az containerapp create \
    --name "$CONTAINER_APP_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --environment "$CAE_NAME" \
    --image "$FULL_IMAGE" \
    --registry-server "${ACR_NAME}.azurecr.io" \
    --registry-username "$ACR_NAME" \
    --registry-password "$ACR_PASSWORD" \
    --target-port 8080 \
    --ingress external \
    --min-replicas 0 \
    --max-replicas 3 \
    --cpu 0.25 \
    --memory 0.5Gi \
    --secrets "azure-openai-key=${AZURE_OPENAI_KEY}" \
    --env-vars \
      "NODE_ENV=production" \
      "PORT=8080" \
      "AZURE_OPENAI_ENDPOINT=${AZURE_OPENAI_ENDPOINT}" \
      "AZURE_OPENAI_KEY=secretref:azure-openai-key" \
      "AZURE_OPENAI_DEPLOYMENT=${AZURE_OPENAI_DEPLOYMENT}" \
      "AZURE_OPENAI_API_VERSION=${AZURE_OPENAI_API_VERSION}" \
      "DAILY_BUDGET_USD=${DAILY_BUDGET_USD}" \
      "ALLOWED_ORIGINS=https://acornwise.com.au,https://www.acornwise.com.au,http://localhost:3000"
fi

echo "✅ [3/3] Fetching service FQDN..."
FQDN=$(az containerapp show \
  --name "$CONTAINER_APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --query "properties.configuration.ingress.fqdn" -o tsv)

echo "=========================================================="
echo "🎉 Deployment Succeeded!"
echo "Service URL: https://${FQDN}"
echo "Health check: https://${FQDN}/health"
echo "=========================================================="
