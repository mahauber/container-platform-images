FROM base
ARG PACKAGE
ARG RUN_AS=65532
USER 0
RUN apk add --no-cache "${PACKAGE}"
ENV JAVA_HOME=/usr/lib/jvm/default-jvm LANG=C.UTF-8 PATH=/usr/lib/jvm/default-jvm/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
USER ${RUN_AS}
CMD ["java", "-version"]
