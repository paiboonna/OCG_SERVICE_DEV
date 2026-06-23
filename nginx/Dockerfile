FROM node:22-alpine AS build

WORKDIR /app/budget-ui

COPY budget-ui/package*.json ./
RUN npm ci

COPY budget-ui/ ./
RUN npm run build

FROM nginx:1.27-alpine

COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/budget-ui/dist /usr/share/nginx/html
COPY nginx/app/nginx-test.html /usr/share/nginx/html/nginx-test.html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
