# The built-in frontend is enough; the syntax directive only costs a registry trip.
# Node 22: the build runs the prerender step through `--experimental-strip-types`,
# which 20 does not have, and the test suite already requires 22.
FROM node:22-alpine AS build
WORKDIR /app
COPY apps/web/package*.json ./
# WebTorrent's browser bundle is vendored in public/, so node_modules only has to
# typecheck and bundle the app. Native postinstalls would need a C++ toolchain
# here (node-datachannel ships no musl prebuild) for code that never runs.
RUN npm ci --ignore-scripts
COPY apps/web/ .

ARG VITE_RECITER_SOURCES="fanar,mp3quran"
ARG VITE_FANAR_API_URL="https://api.cms.itqan.dev"
ARG VITE_MP3QURAN_API_URL="https://api.mp3quran.net/v4"
ARG VITE_TELEMETRY_ENABLED="false"
ARG SITE_URL="https://tilawah.cc"
ENV VITE_RECITER_SOURCES=$VITE_RECITER_SOURCES
ENV VITE_FANAR_API_URL=$VITE_FANAR_API_URL
ENV VITE_MP3QURAN_API_URL=$VITE_MP3QURAN_API_URL
ENV VITE_TELEMETRY_ENABLED=$VITE_TELEMETRY_ENABLED
ENV SITE_URL=$SITE_URL

RUN npm run build

FROM nginx:alpine AS runner
COPY --from=build /app/dist /usr/share/nginx/html
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
