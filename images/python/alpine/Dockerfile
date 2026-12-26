ARG UPSTREAM
FROM ${UPSTREAM} AS upstream
RUN rm -rf /usr/local/bin/pip* /usr/local/lib/python3.*/site-packages/pip*

FROM base
USER 0
RUN apk add --no-cache gdbm libbz2 libffi libuuid ncurses-libs readline sqlite-libs xz-libs zlib
COPY --from=upstream /usr/local /usr/local
ENV LANG=C.UTF-8 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 65532:65532
CMD ["python3"]
