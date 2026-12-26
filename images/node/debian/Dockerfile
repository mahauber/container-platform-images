ARG UPSTREAM
FROM ${UPSTREAM} AS upstream

FROM base
USER 0
RUN apt-get update \
  && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends libatomic1 libstdc++6 \
  && rm -rf /var/lib/apt/lists/* /var/cache/debconf/*-old /var/log/apt /var/log/dpkg.log
COPY --from=upstream /usr/local/bin/node /usr/local/bin/node
ENV NODE_ENV=production
USER 65532:65532
CMD ["node"]
