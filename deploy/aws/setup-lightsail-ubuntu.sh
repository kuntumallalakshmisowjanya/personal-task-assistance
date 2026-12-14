#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this script with sudo: sudo bash deploy/aws/setup-lightsail-ubuntu.sh" >&2
  exit 1
fi

APP_USER="taskpilot"
APP_DIR="/opt/taskpilot"
DATA_DIR="/var/lib/taskpilot"
CONFIG_DIR="/etc/taskpilot"
ENV_FILE="${CONFIG_DIR}/taskpilot.env"
DOMAIN="${1:-_}"

if [[ ! "${DOMAIN}" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "Pass a valid DNS hostname as the first argument (for example, tasks.example.com)." >&2
  exit 1
fi

apt-get update
apt-get install -y git python3 python3-venv python3-pip nginx certbot python3-certbot-nginx openssl

if ! id -u "${APP_USER}" >/dev/null 2>&1; then
  useradd --system --home-dir "${APP_DIR}" --shell /usr/sbin/nologin "${APP_USER}"
fi

if [[ ! -f "${APP_DIR}/app.py" ]]; then
  if [[ -e "${APP_DIR}" ]] && [[ -n "$(ls -A "${APP_DIR}")" ]]; then
    echo "${APP_DIR} exists and is not an empty TaskPilot installation." >&2
    exit 1
  fi
  git clone --branch main --depth 1 \
    https://github.com/kuntumallalakshmisowjanya/personal-task-assistance.git \
    "${APP_DIR}"
fi

install -d -o "${APP_USER}" -g "${APP_USER}" "${APP_DIR}" "${DATA_DIR}"
install -d -o root -g "${APP_USER}" -m 0750 "${CONFIG_DIR}"
chown -R "${APP_USER}:${APP_USER}" "${APP_DIR}" "${DATA_DIR}"

if [[ ! -x "${APP_DIR}/.venv/bin/python" ]]; then
  runuser -u "${APP_USER}" -- python3 -m venv "${APP_DIR}/.venv"
fi
runuser -u "${APP_USER}" -- "${APP_DIR}/.venv/bin/pip" install --upgrade pip
runuser -u "${APP_USER}" -- "${APP_DIR}/.venv/bin/pip" install -r "${APP_DIR}/requirements.txt"

if [[ ! -f "${ENV_FILE}" ]]; then
  SECRET_KEY="$(openssl rand -hex 32)"
  cat > "${ENV_FILE}" <<EOF
SECRET_KEY=${SECRET_KEY}
DATABASE_PATH=${DATA_DIR}/tasks.db
COOKIE_SECURE=true
SEED_DEMO_DATA=false
PORT=5000
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.0-flash
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=
EOF
  chown root:"${APP_USER}" "${ENV_FILE}"
  chmod 0640 "${ENV_FILE}"
fi

cat > /etc/systemd/system/taskpilot.service <<EOF
[Unit]
Description=TaskPilot AI personal task assistant
After=network.target

[Service]
Type=simple
User=${APP_USER}
Group=${APP_USER}
WorkingDirectory=${APP_DIR}
EnvironmentFile=${ENV_FILE}
ExecStart=${APP_DIR}/.venv/bin/waitress-serve --listen=127.0.0.1:5000 app:app
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=${DATA_DIR}

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/nginx/sites-available/taskpilot <<'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name __TASKPILOT_DOMAIN__;

    client_max_body_size 1m;

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
    }
}
EOF
sed -i "s/__TASKPILOT_DOMAIN__/${DOMAIN}/" /etc/nginx/sites-available/taskpilot

rm -f /etc/nginx/sites-enabled/default
ln -sfn /etc/nginx/sites-available/taskpilot /etc/nginx/sites-enabled/taskpilot
nginx -t
systemctl daemon-reload
systemctl enable --now taskpilot
systemctl enable --now nginx
systemctl reload nginx

echo
echo "TaskPilot AI is deployed behind Nginx."
if [[ "${DOMAIN}" == "_" ]]; then
  echo "No domain was configured. Add a domain and TLS before signing in."
else
  echo "After DNS points ${DOMAIN} to this instance, enable TLS with:"
  echo "  sudo certbot --nginx --redirect -d ${DOMAIN}"
fi
echo "Demo data seeding is disabled."
echo "Configure optional integrations in ${ENV_FILE}, then restart with:"
echo "  sudo systemctl restart taskpilot"
