pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
        timeout(time: 45, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '10'))
    }

    environment {
        CI = 'true'
        NEXT_TELEMETRY_DISABLED = '1'
        ACR_NAME = 'acreasyshop1d6f00be6344'
        ACR_LOGIN_SERVER = 'acreasyshop1d6f00be6344.azurecr.io'
        AZURE_CLIENT_ID = 'f5a772cd-aa7f-4238-a016-f74dfa61faa4'
        IMAGE_REPOSITORY = 'easyshop/app'
        NODE_IMAGE = 'node:24.24.0-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202'
    }

    stages {
        stage('Checkout') {
            steps {
                deleteDir()
                checkout scm

                script {
                    env.GIT_SHA = sh(
                        script: 'git rev-parse --short=12 HEAD',
                        returnStdout: true
                    ).trim()

                    env.IMAGE_TAG = "${env.GIT_SHA}-${env.BUILD_NUMBER}"

                    env.IMAGE_REF = "${env.ACR_LOGIN_SERVER}/${env.IMAGE_REPOSITORY}:${env.IMAGE_TAG}"
                }

                sh '''
                    set -eu
                    mkdir -p reports
                    git rev-parse HEAD > reports/git-commit.txt
                '''
            }
        }

        stage('Environment Verification') {
            steps {
                sh '''
                    set -eu

                    test "$(id -un)" = "jenkins"

                    docker info --format '{{json .SecurityOptions}}' |
                        grep -q 'name=rootless'

                    test ! -w /var/run/docker.sock

                    docker version
                    docker buildx version
                    docker compose version

                    az version
                    trivy --version
                    gitleaks version

                    df -h /
                    free -h
                '''
            }
        }

        stage('Secret Scanning') {
            steps {
                sh '''
                    set -eu

                    gitleaks git \
                        --redact \
                        --report-format json \
                        --report-path reports/gitleaks.json \
                        .
                '''
            }
        }

        stage('Application Quality Gates') {
            steps {
                sh '''
                    set -eu

                    docker run --rm \
                        --user 0:0 \
                        -e CI=true \
                        -e NEXT_TELEMETRY_DISABLED=1 \
                        -v "$WORKSPACE:/workspace" \
                        -w /workspace \
                        "$NODE_IMAGE" \
                        sh -ec '
                            node --version
                            npm --version

                            npm ci --no-audit --no-fund

                            npm audit --audit-level=high --json \
                                > reports/npm-audit.json

                            npx --no-install tsc --noEmit

                            npm run test:unit -- \
                                --reporter=default \
                                --reporter=junit \
                                --outputFile=reports/unit-tests.xml
                            test -s reports/unit-tests.xml
                            test -s reports/unit-tests.xml
                        '
                '''
            }

            post {
                always {
                    junit(
                        testResults: 'reports/unit-tests.xml',
                        allowEmptyResults: true
                    )
                }
            }
        }

        stage('Build Application Image') {
            steps {
                sh '''
                    set -eu

                    docker build \
                        --platform linux/amd64 \
                        --label "org.opencontainers.image.revision=$(git rev-parse HEAD)" \
                        --tag "$IMAGE_REF" \
                        .

                    docker image inspect "$IMAGE_REF" \
                        > reports/image-inspect.json
                '''
            }
        }

        stage('Container Security Gate') {
            steps {
                sh '''
                    set -eu

                    trivy image \
                        --image-src docker \
                        --scanners vuln \
                        --severity HIGH,CRITICAL \
                        --exit-code 1 \
                        --timeout 15m \
                        --format json \
                        --output reports/trivy-image.json \
                        "$IMAGE_REF"

                    trivy image \
                        --image-src docker \
                        --scanners secret \
                        --exit-code 1 \
                        --timeout 15m \
                        --format json \
                        --output reports/trivy-secrets.json \
                        "$IMAGE_REF"

                    trivy image \
                        --image-src docker \
                        --scanners secret \
                        --exit-code 1 \
                        --timeout 15m \
                        --format json \
                        --output reports/trivy-secrets.json \
                        "$IMAGE_REF"

                    echo "CONTAINER_SECURITY_GATE_PASS"
                '''
            }
        }

        stage('Publish to Azure Container Registry') {
            steps {
                sh '''
                    set -eu
                    set +x

                    umask 077

                    export AZURE_CONFIG_DIR="$(mktemp -d)"
                    export DOCKER_CONFIG="$(mktemp -d)"

                    cleanup() {
                        docker logout "$ACR_LOGIN_SERVER" \
                            >/dev/null 2>&1 || true

                        az account clear \
                            >/dev/null 2>&1 || true

                        rm -rf -- "$AZURE_CONFIG_DIR" "$DOCKER_CONFIG"
                    }

                    trap cleanup EXIT

                    az login \
                        --identity \
                        --client-id "$AZURE_CLIENT_ID" \
                        --output none

                    token=$(az acr login \
                        --name "$ACR_NAME" \
                        --expose-token \
                        --query accessToken \
                        --output tsv)

                    test -n "$token"

                    printf '%s' "$token" |
                        docker login "$ACR_LOGIN_SERVER" \
                            --username 00000000-0000-0000-0000-000000000000 \
                            --password-stdin

                    unset token

                    docker push "$IMAGE_REF"

                    digest=$(az acr repository show \
                        --name "$ACR_NAME" \
                        --image "$IMAGE_REPOSITORY:$IMAGE_TAG" \
                        --query digest \
                        --output tsv)

                    printf '%s\\n' "$digest" |
                        grep -Eq '^sha256:[0-9a-f]{64}$'

                    printf '%s/%s@%s\\n' \
                        "$ACR_LOGIN_SERVER" \
                        "$IMAGE_REPOSITORY" \
                        "$digest" \
                        > reports/published-image.txt

                    echo "ACR_IMAGE_PUBLISH_PASS"
                '''
            }
        }
    }

    post {
        always {
            archiveArtifacts(
                artifacts: 'reports/**/*',
                allowEmptyArchive: true,
                fingerprint: true
            )

            sh '''
                if test -n "${IMAGE_REF:-}"; then
                    docker image rm "$IMAGE_REF" \
                        >/dev/null 2>&1 || true
                fi
            '''
        }

        success {
            echo 'EASYSHOP_CI_PIPELINE_PASS'
        }

        failure {
            echo 'EASYSHOP_CI_PIPELINE_FAILED'
        }
    }
}
