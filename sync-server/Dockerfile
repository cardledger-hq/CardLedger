FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY server.ts auth.ts ./
EXPOSE 8080
CMD ["node", "server.ts"]
