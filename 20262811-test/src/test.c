#define _POSIX_C_SOURCE 200809L

#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#define DEVICE_PATH "/dev/test_dev"
#define BUFFER_SIZE 1024

static int verify_message(int fd, const char *message, size_t length)
{
    char received[BUFFER_SIZE];
    ssize_t written;
    ssize_t count;

    do {
        written = write(fd, message, length);
    } while (written < 0 && errno == EINTR);
    if (written < 0) {
        perror("write " DEVICE_PATH);
        return -1;
    }
    if ((size_t)written != length) {
        fprintf(stderr, "FAIL: wrote %zd of %zu bytes\n", written, length);
        return -1;
    }
    printf("WROTE (%zd bytes): %.*s\n", written, (int)written, message);

    do {
        count = read(fd, received, sizeof(received));
    } while (count < 0 && errno == EINTR);
    if (count < 0) {
        perror("read " DEVICE_PATH);
        return -1;
    }
    printf("READ  (%zd bytes): %.*s\n", count, (int)count, received);
    if ((size_t)count != length || memcmp(message, received, length) != 0) {
        fputs("FAIL: readback differs from input\n", stderr);
        return -1;
    }
    puts("PASS: readback matches input byte for byte");
    return 0;
}

int main(void)
{
    char *line = NULL;
    size_t allocated = 0;
    ssize_t length;
    int status = EXIT_SUCCESS;
    int fd = open(DEVICE_PATH, O_RDWR | O_CLOEXEC);

    if (fd < 0) {
        perror("open " DEVICE_PATH);
        return EXIT_FAILURE;
    }
    printf("Opened %s for reading and writing\n", DEVICE_PATH);

    while (1) {
        if (isatty(STDIN_FILENO)) {
            fputs("Input text (or quit): ", stdout);
            fflush(stdout);
        }
        length = getline(&line, &allocated, stdin);
        if (length < 0) {
            if (!feof(stdin)) {
                perror("getline");
                status = EXIT_FAILURE;
            }
            break;
        }
        if (length > 0 && line[length - 1] == '\n')
            line[--length] = '\0';
        if (length == 0)
            continue;
        if (length > BUFFER_SIZE || memchr(line, '\0', (size_t)length)) {
            fprintf(stderr, "FAIL: use a text line of at most %d bytes\n", BUFFER_SIZE);
            status = EXIT_FAILURE;
            break;
        }
        if (verify_message(fd, line, (size_t)length) < 0) {
            status = EXIT_FAILURE;
            break;
        }
        if (strcmp(line, "quit") == 0)
            break;
    }

    free(line);
    if (close(fd) < 0) {
        perror("close " DEVICE_PATH);
        return EXIT_FAILURE;
    }
    printf("Closed %s\n", DEVICE_PATH);
    return status;
}
