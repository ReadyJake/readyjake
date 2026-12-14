FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends nodejs poppler-utils && rm -rf /var/lib/apt/lists/* && useradd --create-home --uid 10001 listener
WORKDIR /opt/readyjake
COPY listener/listen.py listener/parse-pdf.mjs listener/
COPY dispatch-parser.mjs .
USER listener
CMD ["sh", "-c", "while true; do python3 listener/listen.py; sleep 60; done"]
