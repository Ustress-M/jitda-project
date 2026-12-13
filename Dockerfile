FROM node:22-alpine
ENV NODE_ENV=production PORT=3000
WORKDIR /app
RUN mkdir -p /app/data && chown node:node /app/data
COPY --chown=node:node package.json server.js index.html .env.example DEPLOYMENT.md ./
USER node
EXPOSE 3000
CMD ["node", "server.js"]
