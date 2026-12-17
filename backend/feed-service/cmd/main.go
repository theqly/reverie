package main

import (
	"feed-service/graph/generated"
	"feed-service/graph/resolver"
	"feed-service/internal/os_client"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/99designs/gqlgen/graphql"
	"github.com/99designs/gqlgen/graphql/handler"
	"github.com/99designs/gqlgen/graphql/handler/extension"
	"github.com/99designs/gqlgen/graphql/handler/transport"
	"github.com/99designs/gqlgen/graphql/playground"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	schema := generated.NewExecutableSchema(generated.Config{
		Resolvers: &resolver.Resolver{OSClient: os_client.NewClient()},
	})
	router := http.NewServeMux()
	router.Handle("POST /query", setupServer(schema))
	router.Handle("GET /{$}", playground.Handler("GraphQL playground", "/query"))
	server := http.Server{
		Addr:              ":" + port,
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
	}
	log.Fatal(server.ListenAndServe())
}

func setupServer(schema graphql.ExecutableSchema) *handler.Server {
	srv := handler.New(schema)
	srv.AddTransport(transport.POST{})
	srv.Use(extension.Introspection{})
	return srv
}
