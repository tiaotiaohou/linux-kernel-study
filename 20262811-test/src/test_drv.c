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
