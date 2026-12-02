FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json ./server/package.json
RUN npm ci --omit=dev
COPY server/src ./server/src
RUN mkdir -p /app/server/uploads
EXPOSE 4000
CMD ["npm", "start"]
