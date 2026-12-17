FROM golang:1.24.1-alpine AS builder
WORKDIR /app
COPY . .

# Download only the dependencies used by the HTTP endpoint.
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    GODEBUG=http2client=0 CGO_ENABLED=0 go build -mod=readonly -o feed-service ./cmd/

FROM alpine:latest
RUN apk --no-cache add ca-certificates
WORKDIR /root/
COPY --from=builder /app/feed-service .

EXPOSE 8080

CMD ["./feed-service"]
