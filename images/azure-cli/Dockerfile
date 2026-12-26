FROM base AS build
USER 0
COPY requirements.txt /tmp/requirements.txt
RUN python3 -m venv /opt/az \
  && /opt/az/bin/pip install --no-cache-dir --only-binary=:all: --require-hashes --requirement /tmp/requirements.txt

FROM base
COPY --from=build /opt/az /opt/az
ENV AZURE_CONFIG_DIR=/tmp/azure PATH=/opt/az/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
CMD ["az", "--help"]
