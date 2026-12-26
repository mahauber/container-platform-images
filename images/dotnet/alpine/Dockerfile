ARG UPSTREAM
FROM ${UPSTREAM} AS upstream

FROM base
USER 0
RUN apk add --no-cache libgcc libssl3 libstdc++ zlib
COPY --from=upstream /usr/share/dotnet /usr/share/dotnet
RUN ln -s /usr/share/dotnet/dotnet /usr/local/bin/dotnet
ENV ASPNETCORE_HTTP_PORTS=8080 DOTNET_ROOT=/usr/share/dotnet DOTNET_RUNNING_IN_CONTAINER=true DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=true
USER 65532:65532
CMD ["dotnet", "--info"]
