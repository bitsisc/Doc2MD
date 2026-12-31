// Package doc2md κρατά την οθόνη της εφαρμογής (φάκελος web) μέσα στο πρόγραμμα.
package doc2md

import "embed"

//go:embed all:web
var Files embed.FS
