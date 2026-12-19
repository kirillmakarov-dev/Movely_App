FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY apps/web/package*.json ./
RUN npm install -g npm@11.21.1 && npm ci --no-fund
COPY apps/web/ ./
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_FACEBOOK_PAGE
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} NEXT_PUBLIC_FACEBOOK_PAGE=${NEXT_PUBLIC_FACEBOOK_PAGE}
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 MOVELY_REFERRAL_DATA_DIR=/data
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/drizzle/*.sql ./drizzle/
RUN mkdir -p /data /app/.next/cache && chown node:node /data /app/.next/cache
USER node
EXPOSE 3000
CMD ["node", "server.js"]
