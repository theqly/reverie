package main

import (
	"encoding/json"
	"feed-service/graph/generated"
	"feed-service/graph/resolver"
	"feed-service/internal/os_client"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestSearchPins(t *testing.T) {
	const id = "b61d3481-b815-44c4-8e08-5b67962c1885"
	for _, tc := range []struct {
		name, query, reply string
		status             int
		want               string
	}{
		{"hit", " озеро ", `{"hits":{"hits":[{"_source":{"pin_id":"` + id + `"}}]}}`, 200, id},
		{"empty", "озеро", `{"hits":{"hits":[]}}`, 200, `"searchPins":[]`},
		{"blank", " ", "", 200, `"searchPins":[]`},
		{"fresh install", "озеро", `{"error":{"type":"index_not_found_exception"}}`, 404, `"searchPins":[]`},
		{"failure", "озеро", `{"error":"bad query"}`, 400, `"errors"`},
		{"timeout", "озеро", `{"timed_out":true}`, 200, `"errors"`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			os := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				var body struct {
					Query struct {
						Match struct {
							Query string `json:"query"`
						} `json:"multi_match"`
					} `json:"query"`
				}
				if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
					t.Error(err)
				}
				if r.URL.Path != "/pins/_search" || body.Query.Match.Query != "озеро" {
					t.Errorf("unexpected request %s %#v", r.URL.Path, body)
				}
				w.WriteHeader(tc.status)
				fmt.Fprint(w, tc.reply)
			}))
			defer os.Close()
			t.Setenv("OPENSEARCH_URL", os.URL)
			srv := setupServer(generated.NewExecutableSchema(generated.Config{
				Resolvers: &resolver.Resolver{OSClient: os_client.NewClient()},
			}))
			body := fmt.Sprintf(`{"query":"query SearchPins($q: String!) { searchPins(query: $q) { pin_id } }","variables":{"q":%q}}`, tc.query)
			req := httptest.NewRequest(http.MethodPost, "/query", strings.NewReader(body))
			req.Header.Set("Content-Type", "application/json")
			rec := httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if !strings.Contains(rec.Body.String(), tc.want) {
				t.Errorf("unexpected GraphQL response: %s", rec.Body.String())
			}
		})
	}
}
