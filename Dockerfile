FROM node:26-slim

ENV NODE_ENV=production
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

COPY server/*.js ./
COPY server/routes/ ./routes/
COPY index.html /app/
COPY css/ /app/css/
COPY js/ /app/js/
COPY images/ /app/images/
COPY sounds/ /app/sounds/

USER node
EXPOSE 3000
CMD ["node", "index.js"]
