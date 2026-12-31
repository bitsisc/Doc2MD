//go:build !windows

package main

// Μόνο για δοκιμές σε άλλο σύστημα: ανοίγει τον server χωρίς παράθυρο.

import (
	"fmt"
	"os"
)

func saveDialog(name string) (string, error) { return os.TempDir() + "/" + name, nil }
func openURL(string)                         {}

func main() {
	u, err := start()
	if err != nil {
		panic(err)
	}
	fmt.Println(u)
	select {}
}
