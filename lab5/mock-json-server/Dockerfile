FROM node:24-bookworm-slim
WORKDIR /usr/src/app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY . .
USER node
EXPOSE 3000
CMD ["node", "./bin/index.js", "/usr/src/app/data.json", "--host=0.0.0.0", "--port=3000"]
