#include<iostream>
#include<vector>
#include<string>
#include<algorithm>
#include<set>

using namespace std;


int main()
{

    vector<int> nums;
    int n,m,a,b;
    int n2=n;
    int cd=0;
    cin >> n >> m >> a >> b;

    nums.push_back(n*a);

    bool tr=true;
    int summ=0;

    while(n>=m)
    {
        summ+=b;
        n-=m;

    }
    summ+=n*a;
    cout << summ;





}