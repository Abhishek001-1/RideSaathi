# --- Build the React app -----------------------------------------------------
FROM node:20-alpine AS build
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Where the offline speech model is hosted (optional; default /models/indic-conformer/).
ARG VITE_OFFLINE_STT_URL=""
ENV VITE_OFFLINE_STT_URL=$VITE_OFFLINE_STT_URL
# Where the offline translation models are hosted: the folder holding the three
# indictrans2-* folders (optional; default /models/). Needs CORS.
ARG VITE_OFFLINE_MODEL_URL=""
ENV VITE_OFFLINE_MODEL_URL=$VITE_OFFLINE_MODEL_URL
RUN npm run build

# --- Serve it with nginx, proxying /api to the backend ------------------------
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /web/dist /usr/share/nginx/html
EXPOSE 80
