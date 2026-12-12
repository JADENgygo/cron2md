FROM node:26.15.0-trixie

RUN npm install -g @openai/codex

RUN mkdir -p /home/node/.codex && chown node:node /home/node/.codex
