// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

interface IRealityETH_ERC20 {
    function askQuestionERC20(
        uint256 templateId,
        string calldata question,
        address arbitrator,
        uint32 timeout,
        uint32 openingTs,
        uint256 nonce,
        uint256 bond
    ) external returns (bytes32);

    function resultFor(bytes32 questionId) external view returns (bytes32);
}

contract TempoPredictionMarket is Ownable {
    using SafeERC20 for IERC20;

    uint256 constant ONE = 1e18;
    uint256 constant MAX_OUTCOMES = 10;

    enum State { Open, Closed, Resolved }

    struct Market {
        IERC20 token;
        uint256 closesAt;
        uint256 outcomeCount;
        uint256 liquidity;
        uint256 balance;
        State state;

        bytes32 questionId;
        IRealityETH_ERC20 reality;

        uint256 resolvedOutcome;

        mapping(uint256 => uint256) shares;        // outcomeId => total shares
        mapping(uint256 => uint256) pool;          // outcomeId => pool balance
        mapping(address => mapping(uint256 => uint256)) userShares;
    }

    uint256 public marketIndex;
    mapping(uint256 => Market) public markets;

    event MarketCreated(uint256 indexed id, address creator);
    event Buy(address indexed user, uint256 indexed marketId, uint256 outcome, uint256 amount);
    event Sell(address indexed user, uint256 indexed marketId, uint256 outcome, uint256 amount);
    event Resolved(uint256 indexed marketId, uint256 outcome);

    constructor() Ownable(msg.sender) {}

    function createMarket(
        IERC20 token,
        uint256 closesAt,
        uint256 outcomeCount,
        string calldata question,
        address arbitrator,
        uint32 timeout,
        uint256 initialLiquidity
    ) external returns (uint256 id) {
        require(outcomeCount >= 2 && outcomeCount <= MAX_OUTCOMES, "bad outcomes");
        require(closesAt > block.timestamp, "bad close");

        id = marketIndex++;
        Market storage m = markets[id];

        m.token = token;
        m.closesAt = closesAt;
        m.outcomeCount = outcomeCount;
        m.state = State.Open;

        // ask reality question
        bytes32 qid = IRealityETH_ERC20(arbitrator).askQuestionERC20(
            2,
            question,
            arbitrator,
            timeout,
            uint32(closesAt),
            0,
            0
        );

        m.questionId = qid;
        m.reality = IRealityETH_ERC20(arbitrator);

        token.safeTransferFrom(msg.sender, address(this), initialLiquidity);

        m.liquidity = initialLiquidity;
        m.balance = initialLiquidity;

        for (uint256 i = 0; i < outcomeCount; i++) {
            m.pool[i] = initialLiquidity;
            m.shares[i] = initialLiquidity;
        }

        emit MarketCreated(id, msg.sender);
    }

    function buy(uint256 id, uint256 outcome, uint256 amount) external {
        Market storage m = markets[id];
        require(m.state == State.Open, "not open");
        require(outcome < m.outcomeCount, "bad outcome");

        m.token.safeTransferFrom(msg.sender, address(this), amount);

        uint256 sharesOut = (amount * ONE) / getPrice(id, outcome);

        m.pool[outcome] += amount;
        m.shares[outcome] += sharesOut;
        m.userShares[msg.sender][outcome] += sharesOut;
        m.balance += amount;

        emit Buy(msg.sender, id, outcome, amount);
    }

    function sell(uint256 id, uint256 outcome, uint256 sharesAmount) external {
        Market storage m = markets[id];
        require(m.state == State.Open, "not open");

        require(m.userShares[msg.sender][outcome] >= sharesAmount, "not enough");

        uint256 value = (sharesAmount * getPrice(id, outcome)) / ONE;

        m.userShares[msg.sender][outcome] -= sharesAmount;
        m.pool[outcome] -= value;
        m.balance -= value;

        m.token.safeTransfer(msg.sender, value);

        emit Sell(msg.sender, id, outcome, value);
    }

    function resolve(uint256 id) external {
        Market storage m = markets[id];
        require(block.timestamp >= m.closesAt, "not closed");

        uint256 outcome = uint256(m.reality.resultFor(m.questionId));
        m.resolvedOutcome = outcome;
        m.state = State.Resolved;

        emit Resolved(id, outcome);
    }

    function claim(uint256 id) external {
        Market storage m = markets[id];
        require(m.state == State.Resolved, "not resolved");

        uint256 sharesWon = m.userShares[msg.sender][m.resolvedOutcome];
        require(sharesWon > 0, "none");

        uint256 payout = sharesWon;

        m.userShares[msg.sender][m.resolvedOutcome] = 0;
        m.balance -= payout;

        m.token.safeTransfer(msg.sender, payout);
    }

    function getPrice(uint256 id, uint256 outcome) public view returns (uint256) {
        Market storage m = markets[id];

        uint256 total;
        for (uint256 i = 0; i < m.outcomeCount; i++) {
            total += m.pool[i];
        }

        return (m.pool[outcome] * ONE) / total;
    }
}