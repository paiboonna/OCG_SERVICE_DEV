# Local Service Ports

Use these ports for local development:

| Service | Port | URL | Purpose |
| --- | ---: | --- | --- |
| budget-api | 3000 | http://localhost:3000 | Main backend API, login, authz, budget data |
| budget-ai | 3010 | http://localhost:3010 | AI document chat API and voice web page |
| budget-afdc-api | 3011 | http://localhost:3011 | AFDC backend API |
| budget-ui | 5173 | http://localhost:5173 | React/Vite frontend |
| budget-ui nginx | 80 | http://localhost | Production React build served by nginx |
| budget-afdc nginx | 80 | http://localhost/budget-afdc/ | AFDC React build served by nginx |

Start all services from this folder:

```cmd
run-budget-services.cmd
```

or:

```powershell
.\run-budget-services.ps1
```

The script opens one PowerShell window per service. Stop a service by pressing
`Ctrl+C` in its window, or by closing that window.

`budget-ui` expects:

```env
VITE_API_URL="http://localhost:3000"
VITE_BUDGET_AI_API_URL="http://localhost:3010"
```

Start order:

```powershell
cd budget-api
node server.js

cd ../budget-ai
npm run dev

cd ../budget-ui
npm run dev
```

For access from other machines, serve the built UI with nginx on port 80:

Native Windows nginx:

```powershell
.\start-budget-native-nginx.cmd
```

This builds `budget-ui` and `budget-afdc-ui`, starts `budget-api` on port
`3000`, starts `budget-ai` on port `3010`, starts `budget-afdc-api` on port
`3011`, and starts nginx on port `80`.

AFDC is available through nginx at:

```text
http://localhost/budget-afdc/
http://<server-ip>/budget-afdc/
```

Stop nginx only:

```powershell
.\stop-nginx-native.cmd
```

If another machine cannot open `http://<server-ip>/`, run PowerShell as
Administrator and allow inbound TCP port `80` in Windows Firewall.

Docker nginx:

```powershell
docker build -f nginx/Dockerfile -t budget-ui-nginx .
docker run --rm -p 80:80 --name budget-ui-nginx budget-ui-nginx
```

Then open `http://<server-ip>/` from another machine on the same network.
