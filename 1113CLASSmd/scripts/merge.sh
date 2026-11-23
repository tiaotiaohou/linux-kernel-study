#!/usr/bin/env bash
# Usage: ./merge.sh file1.txt file2.txt
set -euo pipefail

if (( $# != 2 )) || [[ ! -f $1 || ! -f $2 || ! -r $1 || ! -r $2 ]]; then
    printf 'Usage: %s <file1> <file2> (two readable files)\n' "$0" >&2
    exit 1
fi

LC_ALL=C awk '
BEGIN {
    while (1) {
        x = (getline a < "/dev/fd/3")
        y = (getline b < "/dev/fd/4")
        if (x < 0 || y < 0) exit 2
        if (x == 0 && y == 0) break
        if (x > 0) print a
        if (y > 0) print b
    }
    exit
}' 3<"$1" 4<"$2"
