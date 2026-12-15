from turtle import *

tracer(0)
rt(90)
k=15

rt(30)
for _ in range(3):
    rt(150)
    fd(6*k)
    rt(30)
    fd(12*k)

penup()

for x in range(-50,50):
    for y in range(-50,50):
        goto(x*k,y*k)
        dot(3,'red')

done()