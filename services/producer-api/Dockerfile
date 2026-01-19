FROM node:20-slim

WORKDIR /app

COPY package*.json ./
RUN apt-get update && apt-get install -y curl && npm install

COPY . .
RUN npm run build

EXPOSE 3000

CMD ["npm", "start"]
