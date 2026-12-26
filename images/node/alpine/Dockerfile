ARG UPSTREAM
FROM ${UPSTREAM} AS upstream

FROM base
USER 0
RUN apk add --no-cache libatomic libstdc++
COPY --from=upstream /usr/local/bin/node /usr/local/bin/node
ENV NODE_ENV=production
USER 65532:65532
CMD ["node"]
