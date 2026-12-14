# TaskFlow API image (ch14). Build: docker build -t taskflow-api .  Run: docker run -p 3000:3000 -e JWT_SECRET=... taskflow-api
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY migrations ./migrations
USER node
ENV DB_PATH=/tmp/taskflow.db
EXPOSE 3000
# exec form: node is PID 1 and receives SIGTERM directly (npm start would not forward it reliably)
CMD ["node", "src/server.js"]
