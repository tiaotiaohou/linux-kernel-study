# 《Linux内核原理与分析》第11章test字符设备驱动实验

## 一、实验目的

编写并编译一个以内核内存模拟设备的字符驱动，完成模块加载、设备节点创建、用户程序读写测试和模块卸载。通过比较写入与读回的数据，验证字符设备的读写功能，再查看内核日志核对驱动回调的执行顺序。

## 二、驱动实现

驱动加载时动态申请设备号，注册字符设备，并通过`file_operations`关联`open`、`read`、`write`和`release`。加载脚本从`/proc/devices`查出实际分配的主设备号，并据此创建`/dev/test_dev`。

驱动为每次打开分配一个1024字节的缓冲区。写入时用`copy_from_user()`把数据复制到内核并记录长度，随后将读写位置归零。读取时用`simple_read_from_buffer()`把缓冲区中的有效数据复制回用户空间。关闭设备时释放缓冲区，卸载时注销字符设备并释放设备号。

## 三、实验步骤与截图

### 1. 编译内核模块

在实验目录中执行`make KDIR=/lib/modules/$(uname -r)/build`，生成`test_drv.ko`。用`modinfo -F vermagic ./test_drv.ko`核对模块对应的内核版本，结果与`uname -r`显示的`5.4.233-zhang-syscall`一致。

![图1　编译内核模块并核对版本](images/11.png)

### 2. 编译用户态测试程序

执行`make user`编译`test.c`，生成可执行文件`test`。用`file ./test`确认输出是64位x86-64 ELF文件。

![图2　编译用户态测试程序](images/2.png)

### 3. 加载模块并创建设备节点

运行`sudo -n bash ./test_drv_load`。脚本用`insmod`加载模块，从`/proc/devices`读到主设备号240，再用`mknod`创建字符设备`/dev/test_dev`，次设备号为0。截图中`/proc/modules`有`test_drv`条目，设备节点权限为`0600`。

![图3　加载模块并创建设备节点](images/3.png)

### 4. 运行用户态读写测试

通过标准输入把学号和测试文本送给`sudo ./test`。程序以读写模式打开`/dev/test_dev`，每写入一条文本就立即读回。程序比较读回数据的字节数和内容，两项都一致才输出`PASS`。`quit`也完成一次写入和读回，随后程序关闭设备并退出。

| 写入内容 | 写入字节数 | 读回字节数 | 比较结果 |
| --- | ---: | ---: | --- |
| `Student ID: 20262811` | 20 | 20 | 一致 |
| `Hello, everybody!` | 17 | 17 | 一致 |
| `This is a simple driver` | 23 | 23 | 一致 |
| `quit` | 4 | 4 | 一致 |

![图4　运行读写测试并核对结果](images/4.png)

### 5. 卸载模块并核对清理结果

运行`sudo -n bash ./test_drv_unload`。脚本执行`rmmod test_drv`并删除本次创建的设备节点。随后检查`/proc/modules`和`/dev/test_dev`，确认模块条目和设备节点均已移除。

![图5　卸载模块并核对设备节点清理](images/5.png)

### 6. 检查内核日志

从`dmesg`中筛选本次实验的`test_drv:`日志。日志按顺序记录了模块加载、设备打开、4组写入与读取、设备关闭和模块卸载。每组读写字节数均与用户态测试输出一致。

![图6　核对内核日志中的驱动操作](images/6.png)

## 四、实验结论

本次实验验证了虚拟字符设备的基本读写和模块的加载、卸载流程。测试程序检查数据长度和内容，内核日志用于确认相应的驱动回调已执行。两处证据对应到同一次运行。

## 附录　实验源码

### `test_drv.c`

```c
// SPDX-License-Identifier: GPL-2.0
#include <linux/cdev.h>
#include <linux/fs.h>
#include <linux/init.h>
#include <linux/module.h>
#include <linux/mutex.h>
#include <linux/slab.h>
#include <linux/uaccess.h>

#define DEVICE_NAME "test_dev"
#define BUFFER_SIZE 1024

struct test_buffer {
	struct mutex lock;
	size_t length;
	char data[BUFFER_SIZE];
};

static dev_t test_number;
static struct cdev test_device;

static int test_open(struct inode *inode, struct file *file)
{
	struct test_buffer *buffer;

	buffer = kzalloc(sizeof(*buffer), GFP_KERNEL);
	if (!buffer)
		return -ENOMEM;

	mutex_init(&buffer->lock);
	file->private_data = buffer;
	pr_info("test_drv: open\n");
	return nonseekable_open(inode, file);
}

static int test_release(struct inode *inode, struct file *file)
{
	struct test_buffer *buffer = file->private_data;

	mutex_destroy(&buffer->lock);
	kfree(buffer);
	pr_info("test_drv: release\n");
	return 0;
}

static ssize_t test_read(struct file *file, char __user *dest, size_t count,
			 loff_t *pos)
{
	struct test_buffer *buffer = file->private_data;
	ssize_t transferred;

	mutex_lock(&buffer->lock);
	transferred = simple_read_from_buffer(dest, count, pos, buffer->data,
					      buffer->length);
	mutex_unlock(&buffer->lock);

	if (transferred > 0)
		pr_info("test_drv: read %zd bytes\n", transferred);
	return transferred;
}

static ssize_t test_write(struct file *file, const char __user *source,
			  size_t count, loff_t *pos)
{
	struct test_buffer *buffer = file->private_data;
	char *incoming;

	if (count == 0)
		return 0;
	if (count > BUFFER_SIZE)
		return -EMSGSIZE;

	incoming = kmalloc(count, GFP_KERNEL);
	if (!incoming)
		return -ENOMEM;
	if (copy_from_user(incoming, source, count)) {
		kfree(incoming);
		return -EFAULT;
	}

	mutex_lock(&buffer->lock);
	memcpy(buffer->data, incoming, count);
	buffer->length = count;
	/* Let a read on this descriptor start at the new message. */
	*pos = 0;
	mutex_unlock(&buffer->lock);
	kfree(incoming);
	pr_info("test_drv: write %zu bytes\n", count);
	return count;
}

static const struct file_operations test_fops = {
	.owner = THIS_MODULE,
	.open = test_open,
	.read = test_read,
	.write = test_write,
	.release = test_release,
};

static int __init test_init(void)
{
	int result;

	result = alloc_chrdev_region(&test_number, 0, 1, DEVICE_NAME);
	if (result < 0)
		return result;

	cdev_init(&test_device, &test_fops);
	test_device.owner = THIS_MODULE;
	result = cdev_add(&test_device, test_number, 1);
	if (result < 0) {
		unregister_chrdev_region(test_number, 1);
		return result;
	}

	pr_info("test_drv: loaded /dev/%s major=%u minor=%u\n", DEVICE_NAME,
		MAJOR(test_number), MINOR(test_number));
	return 0;
}

static void __exit test_exit(void)
{
	cdev_del(&test_device);
	unregister_chrdev_region(test_number, 1);
	pr_info("test_drv: unloaded\n");
}

module_init(test_init);
module_exit(test_exit);

MODULE_LICENSE("GPL");
MODULE_DESCRIPTION("Chapter 11 test: memory-backed character device");
```

### `test.c`

```c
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
```

### `Makefile`

```makefile
ifneq ($(KERNELRELEASE),)
obj-m := test_drv.o
else
KDIR ?= /lib/modules/$(shell uname -r)/build
CFLAGS ?= -O2 -Wall -Wextra -Wpedantic

.PHONY: all modules user clean
all: modules

modules:
	$(MAKE) -C "$(KDIR)" M="$(CURDIR)" modules

user: test

test: test.c
	$(CC) $(CPPFLAGS) $(CFLAGS) -std=c11 $(LDFLAGS) -o $@ $< $(LDLIBS)

clean:
	$(MAKE) -C "$(KDIR)" M="$(CURDIR)" clean
	$(RM) -- test
endif
```

### `test_drv_load`

```bash
#!/usr/bin/env bash
set -euo pipefail

module=test_drv
device=test_dev
node=/dev/$device
directory=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)

if [[ $EUID -ne 0 ]]; then
    echo "Run this script with sudo." >&2
    exit 1
fi

exec 9>/run/lock/test_drv-experiment.lock
flock -x 9

if grep -q "^$module " /proc/modules; then
    echo "$module is already loaded." >&2
    exit 1
fi
if [[ -e $node || -L $node ]]; then
    echo "Device path already exists: $node" >&2
    exit 1
fi

rollback() {
    local status=$?
    if (( status != 0 )); then
        echo "Device node setup failed. Unloading $module." >&2
        rmmod "$module" || echo "Could not roll back module load." >&2
    fi
}

set -x
insmod "$directory/$module.ko"
set +x
trap rollback EXIT

major=$(awk -v device="$device" '
    /^Character devices:/ { characters = 1; next }
    /^Block devices:/ { exit }
    characters && $2 == device { print $1; exit }
' /proc/devices)
if [[ ! $major =~ ^[1-9][0-9]*$ ]]; then
    echo "Could not find the assigned major number for $device." >&2
    exit 1
fi

set -x
mknod -m 0600 -- "$node" c "$major" 0
set +x
trap - EXIT

printf 'Loaded %s and created %s (major=%s minor=0)\n' "$module" "$node" "$major"
```

### `test_drv_unload`

```bash
#!/usr/bin/env bash
set -euo pipefail

module=test_drv
device=test_dev
node=/dev/$device

if [[ $EUID -ne 0 ]]; then
    echo "Run this script with sudo." >&2
    exit 1
fi

exec 9>/run/lock/test_drv-experiment.lock
flock -x 9

if ! grep -q "^$module " /proc/modules; then
    echo "$module is not loaded." >&2
    exit 1
fi

major=$(awk -v device="$device" '
    /^Character devices:/ { characters = 1; next }
    /^Block devices:/ { exit }
    characters && $2 == device { print $1; exit }
' /proc/devices)
if [[ ! $major =~ ^[1-9][0-9]*$ ]]; then
    echo "Could not identify the major number for $device." >&2
    exit 1
fi
expected=$(printf '%x:0' "$major")

matching_node() {
    [[ ! -L $node && -c $node && $(stat -c '%t:%T' -- "$node") == "$expected" ]]
}

if [[ -e $node || -L $node ]] && ! matching_node; then
    echo "Device path does not belong to $module: $node" >&2
    exit 1
fi

set -x
rmmod "$module"
if matching_node; then
    rm -- "$node"
fi
set +x

printf 'Unloaded %s.\n' "$module"
```
