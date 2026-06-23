# Budget UI

React/Vite frontend for the budget application.

## Local Ports

`budget-ui` uses port `5173`.

```text
http://localhost:5173
```

It connects to:

| Service | Port | URL |
| --- | ---: | --- |
| budget-api | 3000 | http://localhost:3000 |
| budget-ai | 3010 | http://localhost:3010 |

Required local `.env` values:

```env
VITE_API_URL="http://localhost:3000"
VITE_BUDGET_AI_API_URL="http://localhost:3010"
```

## Start

```bash
npm run dev
```

## Serve with nginx on port 80

Build and run the UI behind nginx:

```bash
cd ..
docker build -f nginx/Dockerfile -t budget-ui-nginx .
docker run --rm -p 80:80 --name budget-ui-nginx budget-ui-nginx
```

Open from another machine on the same network:

```text
http://<server-ip>/
```

The nginx files live in `../nginx`. The container serves the React build and proxies:

| Path | Target |
| --- | --- |
| `/api/budget-ai/*` | `http://host.docker.internal:3010` |
| `/api/*` | `http://host.docker.internal:3000` |

On Docker Desktop for Windows, `host.docker.internal` works by default. On Linux Docker hosts, add `--add-host=host.docker.internal:host-gateway` to the `docker run` command. If port 80 is blocked, run Docker/terminal as Administrator or free the service already using port 80.
