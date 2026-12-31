package main

import (
	"errors"
	"fmt"
	"path/filepath"
	"runtime"
	"unsafe"

	webview2 "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

var (
	comdlg  = windows.NewLazySystemDLL("comdlg32.dll")
	getSave = comdlg.NewProc("GetSaveFileNameW")
	dlgErr  = comdlg.NewProc("CommDlgExtendedError")
	hwnd    uintptr
)

type openFileName struct {
	size                         uint32
	owner, instance              uintptr
	filter, customFilter         *uint16
	maxCustomFilter, filterIdx   uint32
	file                         *uint16
	maxFile                      uint32
	fileTitle                    *uint16
	maxFileTitle                 uint32
	initialDir, title            *uint16
	flags                        uint32
	fileOffset, fileExt          uint16
	defExt                       *uint16
	custData, hook, templateName uintptr
	reserved                     unsafe.Pointer
	reserved2, flagsEx           uint32
}

func saveDialog(name string) (string, error) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	buf := make([]uint16, 4096)
	n, err := windows.UTF16FromString(name)
	if err != nil {
		return "", err
	}
	copy(buf, n)
	filter := []uint16{}
	for _, s := range []string{"Markdown (*.md)", "*.md", "*.*", "*.*"} {
		u, _ := windows.UTF16FromString(s)
		filter = append(filter, u...)
	}
	filter = append(filter, 0)
	ext, _ := windows.UTF16PtrFromString("md")
	o := openFileName{
		owner: hwnd, filter: &filter[0], filterIdx: 1, file: &buf[0], maxFile: uint32(len(buf)), defExt: ext,
		flags: 0x2 | 0x800 | 0x8 | 0x80000 | 0x4, // ερώτηση πριν από αντικατάσταση, υπαρκτός φάκελος
	}
	o.size = uint32(unsafe.Sizeof(o))
	if r, _, _ := getSave.Call(uintptr(unsafe.Pointer(&o))); r == 0 {
		if c, _, _ := dlgErr.Call(); c != 0 {
			return "", fmt.Errorf("dialog error %#x", c)
		}
		return "", nil // ακύρωση
	}
	return windows.UTF16ToString(buf), nil
}

func openURL(u string) {
	p, err := windows.UTF16PtrFromString(u)
	if err == nil {
		_ = windows.ShellExecute(0, nil, p, nil, nil, windows.SW_SHOWNORMAL)
	}
}

func fatal(err error) {
	t, _ := windows.UTF16PtrFromString(err.Error())
	c, _ := windows.UTF16PtrFromString("Doc2MD")
	_, _ = windows.MessageBox(0, t, c, windows.MB_ICONERROR)
}

func main() {
	runtime.LockOSThread()
	if v, err := webviewloader.GetInstalledVersion(); err != nil || v == "" {
		t, _ := windows.UTF16PtrFromString("Λείπει το Microsoft Edge WebView2, που δείχνει την οθόνη του προγράμματος.\nΝα ανοίξει η σελίδα της Microsoft για να το κατεβάσετε;\n\nMicrosoft Edge WebView2 is missing. Open the Microsoft download page?")
		c, _ := windows.UTF16PtrFromString("Doc2MD")
		if r, _ := windows.MessageBox(0, t, c, windows.MB_YESNO|windows.MB_ICONINFORMATION); r == 6 {
			openURL("https://developer.microsoft.com/microsoft-edge/webview2/")
		}
		return
	}
	url, err := start()
	if err != nil {
		fatal(err)
		return
	}
	// μέγεθος παραθύρου ανάλογα με την κλίμακα της οθόνης (100%, 125%, 150%…)
	user := windows.NewLazySystemDLL("user32.dll")
	dpi := uintptr(96)
	if p := user.NewProc("GetDpiForSystem"); p.Find() == nil {
		if d, _, _ := p.Call(); d > 0 {
			dpi = d
		}
	}
	metric := func(i uintptr) uint { v, _, _ := user.NewProc("GetSystemMetrics").Call(i); return uint(v) }
	scale := func(v uint) uint { return v * uint(dpi) / 96 }
	width, height := min(scale(860), metric(0)*95/100), min(scale(740), metric(1)*90/100)

	w := webview2.NewWithOptions(webview2.WebViewOptions{
		DataPath: filepath.Join(dataDir(), "WebView2"), AutoFocus: true,
		WindowOptions: webview2.WindowOptions{Title: "Doc2MD - Kidmedia", Width: width, Height: height, IconId: 1, Center: true},
	})
	if w == nil {
		fatal(errors.New("WebView2"))
		return
	}
	defer w.Destroy()
	hwnd = uintptr(w.Window())
	w.SetSize(int(min(scale(480), width)), int(min(scale(480), height)), webview2.HintMin)
	w.Navigate(url)
	w.Run()
}
