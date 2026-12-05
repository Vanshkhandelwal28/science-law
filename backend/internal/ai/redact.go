package ai

import (
	"regexp"
	"sync"
)

var (
	reCacheMu sync.Mutex
	reCache   = map[string]*regexp.Regexp{}
)

func compiled(pattern string) *regexp.Regexp {
	reCacheMu.Lock()
	defer reCacheMu.Unlock()
	if re, ok := reCache[pattern]; ok {
		return re
	}
	re := regexp.MustCompile(pattern)
	reCache[pattern] = re
	return re
}

// replaceCount replaces every match and increments *count by the number of
// replacements, so the caller can tell the user exactly how much was withheld.
func replaceCount(pattern, subject, repl string, count *int) string {
	re := compiled(pattern)
	matches := re.FindAllStringIndex(subject, -1)
	if len(matches) == 0 {
		return subject
	}
	*count += len(matches)
	return re.ReplaceAllString(subject, repl)
}
