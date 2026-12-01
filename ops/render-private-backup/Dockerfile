FROM postgres:18-bookworm

RUN apt-get update \
    && apt-get install --yes --no-install-recommends age awscli ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --chown=postgres:postgres ops/render-private-backup/backup.sh /usr/local/bin/sts-private-backup
RUN chmod 0755 /usr/local/bin/sts-private-backup

USER postgres
ENTRYPOINT ["/usr/local/bin/sts-private-backup"]
CMD []
