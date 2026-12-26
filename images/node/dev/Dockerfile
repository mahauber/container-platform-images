FROM base AS build
ARG NPM
USER 0
RUN apk add --no-cache npm \
  && npm install --global --prefix /opt/npm "npm@${NPM}"

FROM base
USER 0
RUN apk add --no-cache build-base git python3
COPY --from=build /opt/npm/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
ENV NODE_ENV=development
CMD ["/bin/sh"]
