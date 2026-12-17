package os_client

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"time"

	"github.com/opensearch-project/opensearch-go/v2"
	"github.com/opensearch-project/opensearch-go/v2/opensearchapi"
)

type Client struct {
	client *opensearch.Client
}

func NewClient() *Client {
	addr := os.Getenv("OPENSEARCH_URL")
	if addr == "" {
		addr = "http://opensearch:9200"
	}
	cfg := opensearch.Config{
		Addresses: []string{addr},
	}
	client, err := opensearch.NewClient(cfg)
	if err != nil {
		log.Fatal(err)
	}
	return &Client{client: client}
}

func (c *Client) Search(ctx context.Context, index string, query map[string]interface{}) ([]json.RawMessage, error) {
	body, err := json.Marshal(query)
	if err != nil {
		return nil, err
	}

	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	res, err := opensearchapi.SearchRequest{
		Index: []string{index},
		Body:  bytes.NewReader(body),
	}.Do(ctx, c.client)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode == 404 {
		// The first pin.created event creates the index on an empty installation.
		var failure struct {
			Error struct {
				Type string `json:"type"`
			} `json:"error"`
		}
		if json.NewDecoder(res.Body).Decode(&failure) == nil && failure.Error.Type == "index_not_found_exception" {
			return nil, nil
		}
	}
	if res.IsError() {
		return nil, fmt.Errorf("opensearch search failed: HTTP %d", res.StatusCode)
	}

	var result struct {
		TimedOut bool `json:"timed_out"`
		Shards   struct {
			Failed int `json:"failed"`
		} `json:"_shards"`
		Hits struct {
			Hits []struct {
				Source json.RawMessage `json:"_source"`
			} `json:"hits"`
		} `json:"hits"`
	}
	if err := json.NewDecoder(res.Body).Decode(&result); err != nil {
		return nil, err
	}

	if result.TimedOut || result.Shards.Failed > 0 {
		return nil, fmt.Errorf("incomplete opensearch response")
	}

	var sources []json.RawMessage
	for _, hit := range result.Hits.Hits {
		sources = append(sources, hit.Source)
	}
	return sources, nil
}
