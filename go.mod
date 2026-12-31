module doc2md

go 1.26.0

require github.com/jchv/go-webview2 v0.0.0-20260205173254-56598839c808

require (
	github.com/jchv/go-winloader v0.0.0-20250406163304-c1995be93bd1 // indirect
	golang.org/x/sys v0.51.0
)

// Ο ίδιος κώδικας, από το επίσημο αντίγραφο της Go στο GitHub.
replace golang.org/x/sys => github.com/golang/sys v0.51.0
