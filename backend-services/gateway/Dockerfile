FROM envoyproxy/envoy:v1.36.4
COPY envoy.yaml start.sh /app/
USER 10016
EXPOSE 9090
ENTRYPOINT ["/bin/sh", "/app/start.sh"]
