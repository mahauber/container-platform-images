FROM base AS build
USER 0
RUN apk add --no-cache npm
WORKDIR /opt/npm
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

FROM base
USER 0
RUN apk add --no-cache build-base git python3
COPY --from=build /opt/npm/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
ENV NODE_ENV=development
CMD ["/bin/sh"]
