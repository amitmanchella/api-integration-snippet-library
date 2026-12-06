FROM nginx:1.28-alpine
COPY web-app /usr/share/nginx/html
COPY vendors /usr/share/nginx/html/vendors
COPY metadata-index.json /usr/share/nginx/html/metadata-index.json
COPY web-app/nginx.conf /etc/nginx/conf.d/default.conf
