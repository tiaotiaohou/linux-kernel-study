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
