ARG UPSTREAM
FROM ${UPSTREAM} AS upstream
RUN rm -rf /usr/local/bin/pip* /usr/local/lib/python3.*/site-packages/pip*

FROM base
USER 0
RUN apt-get update \
  && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    libbz2-1.0 libffi8 libgdbm6t64 liblzma5 libncursesw6 libreadline8t64 libsqlite3-0 libssl3t64 libuuid1 libzstd1 netbase zlib1g \
  && rm -rf /var/lib/apt/lists/* /var/cache/debconf/*-old /var/log/apt /var/log/dpkg.log
COPY --from=upstream /usr/local /usr/local
RUN ldconfig
ENV LANG=C.UTF-8 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 65532:65532
CMD ["python3"]
